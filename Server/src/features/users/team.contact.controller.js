import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import sendMail from "../../utils/send.mail.js";

const TEAM_DIRECTORY = {
  bassant: { name: "Bassant", email: "bassanttech@gmail.com" },
  malak: { name: "Malak", email: "malakhany1422006@gmail.com" },
  eslam: { name: "Eslam", email: "eslamnagm61@gmail.com" },
  amr: { name: "Amr", email: "amrkhaledhassan72@gmail.com" },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const teamContactController = asyncWrapper(async (req, res) => {
  const memberKey = String(req.body?.memberId ?? "").trim().toLowerCase();
  const member = TEAM_DIRECTORY[memberKey];
  if (!member) {
    throw generateError("Team member not found", 404);
  }

  const senderName = String(req.body?.senderName ?? "").trim();
  const senderEmail = String(req.body?.senderEmail ?? "").trim();
  const subject = String(req.body?.subject ?? "").trim();
  const message = String(req.body?.message ?? "").trim();

  if (senderName.length < 2 || senderName.length > 100) {
    throw generateError("Please enter your name (2-100 characters)", 400);
  }
  if (!EMAIL_RE.test(senderEmail) || senderEmail.length > 160) {
    throw generateError("Please enter a valid email address", 400);
  }
  if (subject.length < 2 || subject.length > 140) {
    throw generateError("Please enter a subject (2-140 characters)", 400);
  }
  if (message.length < 2 || message.length > 2000) {
    throw generateError("Please enter a message (2-2000 characters)", 400);
  }

  const html = `<div style="font-family: Arial, sans-serif; color: #111827; white-space: pre-wrap; line-height: 1.6;">${escapeHtml(message)}</div>`;

  const safeHeaderName = senderName.replace(/["\r\n<>]/g, "");
  await sendMail(member.email, subject, html, {
    fromName: `${safeHeaderName} (${senderEmail})`,
    replyTo: `"${safeHeaderName}" <${senderEmail}>`,
  });

  return res.status(200).json({
    success: true,
    message: `Email sent to ${member.name} successfully`,
  });
});

export default teamContactController;
