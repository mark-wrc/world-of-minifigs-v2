import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    lastName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    username: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-z0-9_]+$/,
    },
    dateOfBirth: {
      type: Date,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    contactNumber: {
      type: String,
      required: true,
      trim: true,
    },
    addresses: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: "UserAddress",
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
      maxlength: 128,
    },
    role: {
      type: String,
      enum: ["admin", "customer", "dealer", "wholesaler"],
      default: "customer",
    },
    dealerStatus: {
      type: String,
      enum: ["none", "pending", "approved", "rejected"],
      default: "none",
      index: true,
    },
    wholesalerStatus: {
      type: String,
      enum: ["none", "pending", "approved", "rejected"],
      default: "none",
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isTaxExempt: {
      type: Boolean,
      default: false,
    },
    stripeCustomerId: {
      type: String,
      sparse: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    lastLogin: {
      type: Date,
    },
    verificationToken: {
      type: String,
    },
    verificationTokenExpiry: {
      type: Date,
    },
    resetPasswordToken: {
      type: String,
    },
    resetPasswordTokenExpiry: {
      type: Date,
    },
    refreshToken: {
      type: String,
    },
    refreshTokenExpiry: {
      type: Date,
    },
    profilePicture: {
      publicId: {
        type: String,
      },
      url: {
        type: String,
      },
    },
    // Set when an admin makes this account a salesman (Admin → Salesmen).
    // `active` controls whether they show in the sign-up "Who invited you?"
    // list and whether their invite link works. Switching them off keeps
    // their past invites and sales.
    salesman: {
      active: { type: Boolean },
      code: { type: String, trim: true, uppercase: true, maxlength: 30 },
      since: { type: Date },
      notes: { type: String, trim: true, maxlength: 500 },
    },
    // The salesman who invited this person (chosen at sign-up, or set by an
    // admin), and when they were linked. Only orders after invitedAt count
    // toward the salesman's sales.
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    invitedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes

// Fast lookup + uniqueness guarantee 
userSchema.index(
  { username: 1 },
  {
    unique: true,
    collation: { locale: "en", strength: 2 }, // case-insensitive
  }
);

userSchema.index(
  { email: 1 },
  {
    unique: true,
    collation: { locale: "en", strength: 2 },
  }
);

// Faster sorting and filtering
userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });
userSchema.index({ isVerified: 1 });
userSchema.index({ createdAt: -1 });

// Salesmen: each invite code is unique; invitees are looked up by salesman.
userSchema.index(
  { "salesman.code": 1 },
  {
    unique: true,
    partialFilterExpression: { "salesman.code": { $type: "string" } },
  }
);
userSchema.index({ invitedBy: 1 });

const User = mongoose.model("User", userSchema);

export default User;
