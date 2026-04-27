const nodemailer = require('nodemailer');

const sendEmail = async (to, subject, body, isHtml = false) => {
  try {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      console.log('Mock Email Sent (Credentials Missing):', { to, subject, body });
      return true;
    }

    const transporter = nodemailer.createTransport({
      host: 'smtp-relay.brevo.com',
      port: 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    const mailOptions = {
      from: '"Smart Lab" <chmicalguy@gmail.com>',
      to,
      subject,
      ...(isHtml ? { html: body } : { text: body }),
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('✅ Email sent successfully! Message ID:', info.messageId);
    return true;
  } catch (error) {
    console.error('❌ Email sending error details:', error);
    return false;
  }
};

module.exports = { sendEmail };
