// Sent when an admin makes someone a salesman (or switches them back on).
export const getSalesmanWelcomeEmailTemplate = (user, inviteLink) => {
  const name = `${user.firstName} ${user.lastName}`.trim() || user.username;
  const appName = process.env.SMTP_FROM_NAME || "World of Minifigs";

  return `
    <p>Hi ${name}!</p>
    <p>You've been added as a <strong>salesman</strong> for ${appName}. Thank you for helping us grow!</p>
    <p>Here is your personal invite link: <strong><a href="${inviteLink}" style="word-break:break-all;">${inviteLink}</a></strong></p>
    <p>Share it with anyone who'd like to join. When they open it and create an account, you're automatically picked as the person who invited them.</p>
    <p>You can find this link any time when you're logged in: open your account menu (top right) and choose <strong>My Invites</strong>. There you can also see everyone who signed up with your link.</p>
    <p>If you have any questions, just reply to this email or contact us at <strong>(760) 800-8400</strong>.</p>
    <p><strong>Best regards,</strong><br/>${appName}</p>
  `;
};
