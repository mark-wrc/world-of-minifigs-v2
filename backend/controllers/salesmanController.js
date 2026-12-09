import crypto from "crypto";
import mongoose from "mongoose";
import User from "../models/user.model.js";
import Order from "../models/order.model.js";
import { ORDER_STATUSES } from "../constants/orderConstants.js";
import { getRefundedTotal } from "../../shared/orderLines.js";
import sendEmail from "../utils/sendEmail.js";
import { getSalesmanWelcomeEmailTemplate } from "../utils/Email/salesmanEmail.js";

// Salesmen: WOM accounts an admin marks as salesmen. A new person can pick
// one at sign-up ("Who invited you?"), or arrive through the salesman's
// invite link (/?ref=CODE), which picks them automatically.
//
//   Invites  = people linked to the salesman who verified their email
//              (unverified ones are shown as pending).
//   Sales    = what those people paid on their orders (paid, on hold,
//              shipped, delivered), shipping and tax included, minus refunds.
//              Only orders placed after they were linked count.

// Orders that count toward a salesman's sales.
const COUNTED_STATUSES = [
  ORDER_STATUSES.ON_HOLD,
  ORDER_STATUSES.PAID,
  ORDER_STATUSES.SHIPPED,
  ORDER_STATUSES.DELIVERED,
];

const CODE_PATTERN = /^[A-Z0-9_-]{3,30}$/;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const fullName = (u) => `${u?.firstName || ""} ${u?.lastName || ""}`.trim();

const bad = (res, message, description, status = 400) =>
  res.status(status).json({ success: false, message, description });

const serverError = (res, what, error) => {
  console.error(`Salesman ${what} error:`, error);
  return res.status(500).json({
    success: false,
    message: `Failed to ${what}`,
    description: "An unexpected error occurred. Please try again.",
  });
};

// Active salesmen whose own account is still on.
const ACTIVE_SALESMAN = {
  "salesman.active": true,
  isActive: { $ne: false },
};

// Optional ?from=&to= (dates). "to" includes that whole day.
const parseRange = ({ from, to } = {}) => {
  const range = {};
  const start = from ? new Date(from) : null;
  const end = to ? new Date(to) : null;
  if (start && !isNaN(start)) range.$gte = start;
  if (end && !isNaN(end)) {
    end.setHours(23, 59, 59, 999);
    range.$lte = end;
  }
  return Object.keys(range).length ? range : null;
};

const inRange = (date, range) =>
  !range ||
  (date &&
    (!range.$gte || date >= range.$gte) &&
    (!range.$lte || date <= range.$lte));

// What each invitee paid, by user id: their counted orders placed after they
// were linked to the salesman (and inside the date range, if any).
const spendingByUser = async (invitees, range) => {
  const spent = new Map(invitees.map((u) => [String(u._id), 0]));
  if (!invitees.length) return spent;

  const linkedAt = new Map(
    invitees.map((u) => [String(u._id), u.invitedAt || u.createdAt]),
  );
  const orderMatch = {
    userId: { $in: invitees.map((u) => u._id) },
    status: { $in: COUNTED_STATUSES },
  };
  if (range) orderMatch.createdAt = range;

  const orders = await Order.find(orderMatch)
    .select("userId createdAt payment.totalAmount refunds")
    .lean();

  for (const order of orders) {
    const id = String(order.userId);
    const since = linkedAt.get(id);
    if (since && order.createdAt < since) continue;
    const net = (Number(order.payment?.totalAmount) || 0) - getRefundedTotal(order);
    spent.set(id, round2((spent.get(id) || 0) + Math.max(0, net)));
  }
  return spent;
};

// A readable, unique invite code from the person's first name, e.g. JOHN4821.
const makeCode = async (user) => {
  const base =
    String(user.firstName || user.username || "WOM")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 10) || "WOM";
  for (let i = 0; i < 20; i += 1) {
    const code = `${base}${crypto.randomInt(1000, 10000)}`;
    if (!(await User.exists({ "salesman.code": code }))) return code;
  }
  return `${base}${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
};

// Email the salesman their invite link. Never fails the request: returns
// whether the email went out.
const sendWelcomeEmail = async (user) => {
  try {
    const link = `${process.env.FRONTEND_URL}/?ref=${encodeURIComponent(user.salesman.code)}`;
    await sendEmail({
      email: user.email,
      subject: `You're now a salesman - ${process.env.SMTP_FROM_NAME || "World of Minifigs"}`,
      message: getSalesmanWelcomeEmailTemplate(user, link),
    });
    return true;
  } catch (error) {
    console.error("Salesman welcome email failed:", user.email, error.message);
    return false;
  }
};

const cleanCode = (value) =>
  String(value || "")
    .trim()
    .toUpperCase();

const codeTaken = (code, exceptId) =>
  User.exists({ "salesman.code": code, _id: { $ne: exceptId } });

const salesmanView = (user, stats = {}) => ({
  _id: user._id,
  name: fullName(user),
  email: user.email,
  username: user.username,
  role: user.role,
  accountActive: user.isActive !== false,
  active: Boolean(user.salesman?.active),
  code: user.salesman?.code,
  since: user.salesman?.since,
  notes: user.salesman?.notes || "",
  verifiedInvites: stats.verifiedInvites || 0,
  pendingInvites: stats.pendingInvites || 0,
  sales: round2(stats.sales || 0),
});

//------------------------------------------------ Public: sign-up list ------------------------------------------
// GET /api/v1/public/salesmen
// Names (and codes, for invite links) of active salesmen. Never emails.
export const getPublicSalesmen = async (req, res) => {
  try {
    const users = await User.find(ACTIVE_SALESMAN)
      .select("firstName lastName salesman.code")
      .sort({ firstName: 1, lastName: 1 })
      .lean();
    return res.status(200).json({
      success: true,
      salesmen: users.map((u) => ({
        _id: u._id,
        name: fullName(u),
        code: u.salesman?.code,
      })),
    });
  } catch (error) {
    return serverError(res, "load salesmen", error);
  }
};

// For register(): the salesman a new person picked, if it's a real, active
// one. Anything else is ignored, so sign-up is never blocked by it.
export const findActiveSalesman = async (id) => {
  if (!id || !mongoose.isValidObjectId(id)) return null;
  return User.findOne({ _id: id, ...ACTIVE_SALESMAN }).select("_id").lean();
};

//------------------------------------------------ Admin: list with stats ------------------------------------------
// GET /api/v1/admin/users/salesmen?from=&to=
// Every salesman (switched off ones too), with invites and sales. The date
// range limits invites by when they signed up and sales by order date.
export const getSalesmen = async (req, res) => {
  try {
    const range = parseRange(req.query);
    const salesmen = await User.find({ "salesman.code": { $exists: true } })
      .select("firstName lastName email username role isActive salesman")
      .lean();
    if (!salesmen.length) {
      return res.status(200).json({ success: true, salesmen: [] });
    }

    const invitees = await User.find({
      invitedBy: { $in: salesmen.map((s) => s._id) },
    })
      .select("invitedBy invitedAt createdAt isVerified")
      .lean();
    const spent = await spendingByUser(invitees, range);

    const stats = new Map();
    for (const u of invitees) {
      const key = String(u.invitedBy);
      const s = stats.get(key) || { verifiedInvites: 0, pendingInvites: 0, sales: 0 };
      if (inRange(u.invitedAt || u.createdAt, range)) {
        if (u.isVerified) s.verifiedInvites += 1;
        else s.pendingInvites += 1;
      }
      s.sales += spent.get(String(u._id)) || 0;
      stats.set(key, s);
    }

    return res.status(200).json({
      success: true,
      salesmen: salesmen
        .map((u) => salesmanView(u, stats.get(String(u._id))))
        .sort((a, b) => b.verifiedInvites - a.verifiedInvites || b.sales - a.sales),
    });
  } catch (error) {
    return serverError(res, "load salesmen", error);
  }
};

//------------------------------------------------ Admin: people who can be added ------------------------------------------
// GET /api/v1/admin/users/salesmen/candidates?search=
// Verified, active accounts that aren't salesmen yet, for the Add picker.
export const getSalesmanCandidates = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim().slice(0, 100);
    const filter = {
      "salesman.code": { $exists: false },
      isActive: { $ne: false },
      isVerified: true,
    };
    if (search) {
      const pattern = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { firstName: pattern },
        { lastName: pattern },
        { username: pattern },
        { email: pattern },
      ];
    }
    const users = await User.find(filter)
      .select("firstName lastName email username role")
      .sort({ firstName: 1, lastName: 1 })
      .lean();
    return res.status(200).json({
      success: true,
      users: users.map((u) => ({
        _id: u._id,
        name: fullName(u),
        email: u.email,
        username: u.username,
        role: u.role,
      })),
    });
  } catch (error) {
    return serverError(res, "search users", error);
  }
};

//------------------------------------------------ Admin: add ------------------------------------------
// POST /api/v1/admin/users/salesmen   { userId, code?, notes? }
export const addSalesman = async (req, res) => {
  try {
    const { userId, notes } = req.body || {};
    if (!mongoose.isValidObjectId(userId)) {
      return bad(res, "Choose a user", "Pick the account to make a salesman.");
    }
    const user = await User.findById(userId);
    if (!user) return bad(res, "User not found", "That account no longer exists.", 404);
    if (user.salesman?.code) {
      return bad(
        res,
        "Already a salesman",
        `${fullName(user)} is already on the Salesmen list. Switch them on there instead.`,
        409,
      );
    }
    if (user.isActive === false) {
      return bad(res, "Account is switched off", "Only active accounts can be salesmen.");
    }

    let code = cleanCode(req.body?.code);
    if (code) {
      if (!CODE_PATTERN.test(code)) {
        return bad(res, "Invalid invite code", "Use 3 to 30 letters, numbers, - or _.");
      }
      if (await codeTaken(code, user._id)) {
        return bad(res, "Invite code taken", `Another salesman already uses ${code}.`, 409);
      }
    } else {
      code = await makeCode(user);
    }

    user.salesman = {
      active: true,
      code,
      since: new Date(),
      notes: typeof notes === "string" ? notes.trim().slice(0, 500) : "",
    };
    await user.save();
    const emailed = await sendWelcomeEmail(user);

    return res.status(201).json({
      success: true,
      message: "Salesman added",
      description: emailed
        ? `${fullName(user)} is now a salesman. We emailed them their invite link.`
        : `${fullName(user)} is now a salesman, but the email with their link couldn't be sent. Copy the link from the table and send it to them.`,
      emailed,
      salesman: salesmanView(user),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return bad(res, "Invite code taken", "Another salesman already uses that code.", 409);
    }
    return serverError(res, "add salesman", error);
  }
};

//------------------------------------------------ Admin: edit / switch on or off ------------------------------------------
// PUT /api/v1/admin/users/salesmen/:id   { code?, notes?, active? }
export const updateSalesman = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return bad(res, "Salesman not found", "That salesman does not exist.", 404);
    }
    const user = await User.findById(id);
    if (!user?.salesman?.code) {
      return bad(res, "Salesman not found", "That salesman does not exist.", 404);
    }

    const { notes, active } = req.body || {};
    if (req.body?.code !== undefined) {
      const code = cleanCode(req.body.code);
      if (!CODE_PATTERN.test(code)) {
        return bad(res, "Invalid invite code", "Use 3 to 30 letters, numbers, - or _.");
      }
      if (await codeTaken(code, user._id)) {
        return bad(res, "Invite code taken", `Another salesman already uses ${code}.`, 409);
      }
      user.salesman.code = code;
    }
    if (typeof notes === "string") user.salesman.notes = notes.trim().slice(0, 500);
    const switchedOn = active === true && !user.salesman.active;
    if (typeof active === "boolean") user.salesman.active = active;
    await user.save();
    // Switched back on: send them their link again.
    if (switchedOn) await sendWelcomeEmail(user);

    return res.status(200).json({
      success: true,
      message: "Salesman updated",
      description:
        typeof active === "boolean" && Object.keys(req.body).length === 1
          ? `${fullName(user)} is now ${active ? "active" : "switched off"}.`
          : `${fullName(user)}'s details were saved.`,
      salesman: salesmanView(user),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return bad(res, "Invite code taken", "Another salesman already uses that code.", 409);
    }
    return serverError(res, "update salesman", error);
  }
};

//------------------------------------------------ Admin: the people they invited ------------------------------------------
// GET /api/v1/admin/users/salesmen/:id/invitees?from=&to=
export const getSalesmanInvitees = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return bad(res, "Salesman not found", "That salesman does not exist.", 404);
    }
    const range = parseRange(req.query);
    const invitees = await User.find({ invitedBy: id })
      .select("firstName lastName email username role isVerified invitedAt createdAt")
      .sort({ invitedAt: -1, createdAt: -1 })
      .lean();
    const spent = await spendingByUser(invitees, range);

    return res.status(200).json({
      success: true,
      invitees: invitees.map((u) => ({
        _id: u._id,
        name: fullName(u),
        email: u.email,
        username: u.username,
        role: u.role,
        isVerified: Boolean(u.isVerified),
        invitedAt: u.invitedAt || u.createdAt,
        spent: spent.get(String(u._id)) || 0,
      })),
    });
  } catch (error) {
    return serverError(res, "load invitees", error);
  }
};

//------------------------------------------------ Salesman: my invites ------------------------------------------
// GET /api/v1/auth/salesman/me
// The signed-in salesman's own link code, counts and invitees. Only names,
// sign-up dates and verified/pending: no emails or spending.
export const getMyInvites = async (req, res) => {
  try {
    const me = req.user;
    if (!me?.salesman?.active || !me.salesman.code) {
      return bad(res, "Not a salesman", "Invite links are for World of Minifigs salesmen.", 403);
    }
    const invitees = await User.find({ invitedBy: me._id })
      .select("firstName lastName username isVerified invitedAt createdAt")
      .sort({ invitedAt: -1, createdAt: -1 })
      .lean();
    const list = invitees.map((u) => ({
      _id: u._id,
      name: fullName(u) || u.username,
      isVerified: Boolean(u.isVerified),
      invitedAt: u.invitedAt || u.createdAt,
    }));
    const verified = list.filter((u) => u.isVerified).length;

    return res.status(200).json({
      success: true,
      code: me.salesman.code,
      verifiedInvites: verified,
      pendingInvites: list.length - verified,
      invitees: list,
    });
  } catch (error) {
    return serverError(res, "load your invites", error);
  }
};

//------------------------------------------------ Admin: change who invited a user ------------------------------------------
// PUT /api/v1/admin/users/:id/invited-by   { salesmanId }   (null clears it)
export const setUserInvitedBy = async (req, res) => {
  try {
    const { id } = req.params;
    const salesmanId = req.body?.salesmanId || null;
    if (!mongoose.isValidObjectId(id)) {
      return bad(res, "User not found", "The requested user does not exist.", 404);
    }
    const user = await User.findById(id);
    if (!user) return bad(res, "User not found", "The requested user does not exist.", 404);

    if (salesmanId) {
      if (!mongoose.isValidObjectId(salesmanId) || String(salesmanId) === String(id)) {
        return bad(res, "Invalid salesman", "A person can't be their own salesman.");
      }
      const salesman = await User.findOne({
        _id: salesmanId,
        "salesman.code": { $exists: true },
      })
        .select("firstName lastName")
        .lean();
      if (!salesman) return bad(res, "Salesman not found", "Pick someone from the Salesmen list.", 404);
      // Keep the original link date when correcting the salesman; a person
      // linked for the first time only counts from now on.
      if (!user.invitedBy || !user.invitedAt) user.invitedAt = new Date();
      user.invitedBy = salesman._id;
      await user.save();
      return res.status(200).json({
        success: true,
        message: "Invited by updated",
        description: `${fullName(user)} is now linked to ${fullName(salesman)}.`,
        user: { _id: user._id, invitedBy: user.invitedBy, invitedAt: user.invitedAt },
      });
    }

    user.invitedBy = undefined;
    user.invitedAt = undefined;
    await user.save();
    return res.status(200).json({
      success: true,
      message: "Invited by cleared",
      description: `${fullName(user)} is no longer linked to a salesman.`,
      user: { _id: user._id, invitedBy: null, invitedAt: null },
    });
  } catch (error) {
    return serverError(res, "update invited by", error);
  }
};
