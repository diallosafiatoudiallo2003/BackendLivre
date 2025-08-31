const nodemailer = require('nodemailer');

// Configuration du transporteur email
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  secure: process.env.EMAIL_PORT === '465', // true pour 465, false pour les autres ports
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  },
  // Désactiver la vérification SSL pour les certificats auto-signés
  tls: {
    rejectUnauthorized: false
  }
});

// Fonction d'envoi d'email
const sendEmail = async (options) => {
  const mailOptions = {
    from: `${process.env.EMAIL_FROM_NAME || 'Plateforme de Livres'} <${process.env.EMAIL_USER}>`,
    to: options.email,
    subject: options.subject,
    text: options.message,
    html: options.html || options.message
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('Email envoyé:', info.messageId);
    return info;
  } catch (error) {
    console.error('Erreur lors de l\'envoi de l\'email:', error);
    throw error;
  }
};

// Templates d'emails
const emailTemplates = {
  // Template de vérification d'email
  verificationEmail: (user, verificationUrl) => ({
    subject: 'Vérification de votre compte',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Bonjour ${user.prenom} ${user.nom},</h2>
        <p>Merci de vous être inscrit sur notre plateforme de livres numériques.</p>
        <p>Pour activer votre compte, veuillez cliquer sur le bouton ci-dessous :</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${verificationUrl}" 
             style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
            Vérifier mon compte
          </a>
        </div>
        <p>Ou copiez ce lien dans votre navigateur :</p>
        <p style="word-break: break-all; color: #666;">${verificationUrl}</p>
        <p>Ce lien expirera dans 10 minutes.</p>
        <p>Cordialement,<br>L'équipe de la Plateforme de Livres</p>
      </div>
    `
  }),

  // Template de réinitialisation de mot de passe
  resetPasswordEmail: (user, resetUrl) => ({
    subject: 'Réinitialisation de votre mot de passe',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Bonjour ${user.prenom} ${user.nom},</h2>
        <p>Vous avez demandé la réinitialisation de votre mot de passe.</p>
        <p>Cliquez sur le bouton ci-dessous pour créer un nouveau mot de passe :</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${resetUrl}" 
             style="background-color: #dc3545; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
            Réinitialiser mon mot de passe
          </a>
        </div>
        <p>Ou copiez ce lien dans votre navigateur :</p>
        <p style="word-break: break-all; color: #666;">${resetUrl}</p>
        <p>Ce lien expirera dans 10 minutes.</p>
        <p>Si vous n'avez pas demandé cette réinitialisation, ignorez cet email.</p>
        <p>Cordialement,<br>L'équipe de la Plateforme de Livres</p>
      </div>
    `
  }),

  // Template de confirmation d'achat
  purchaseConfirmation: (user, purchase, book) => ({
    subject: `Confirmation d'achat - ${book.titre}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Merci pour votre achat, ${user.prenom} !</h2>
        <div style="border: 1px solid #ddd; padding: 20px; margin: 20px 0; border-radius: 5px;">
          <h3 style="margin-top: 0;">${book.titre}</h3>
          <p><strong>Auteur :</strong> ${book.auteur}</p>
          <p><strong>Prix :</strong> ${purchase.prix} ${purchase.devise}</p>
          <p><strong>Date d'achat :</strong> ${new Date(purchase.createdAt).toLocaleDateString('fr-FR')}</p>
          <p><strong>Référence :</strong> ${purchase.referencePaiement}</p>
        </div>
        <p>Votre livre est maintenant disponible dans votre bibliothèque.</p>
        <p>Bonne lecture !</p>
        <p>Cordialement,<br>L'équipe de la Plateforme de Livres</p>
      </div>
    `
  }),

  // Template de notification de nouveau livre
  newBookNotification: (user, book) => ({
    subject: `Nouveau livre disponible - ${book.titre}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Bonjour ${user.prenom},</h2>
        <p>Un nouveau livre correspondant à vos préférences est disponible :</p>
        <div style="border: 1px solid #ddd; padding: 20px; margin: 20px 0; border-radius: 5px;">
          <h3 style="margin-top: 0;">${book.titre}</h3>
          <p><strong>Auteur :</strong> ${book.auteur}</p>
          <p><strong>Genre :</strong> ${book.genre}</p>
          <p><strong>Prix :</strong> ${book.prix} ${book.devise}</p>
          <p>${book.description.substring(0, 200)}...</p>
        </div>
        <p>Découvrez ce livre dès maintenant !</p>
        <p>Cordialement,<br>L'équipe de la Plateforme de Livres</p>
      </div>
    `
  }),

  // Template de notification de promotion
  promotionNotification: (user, book) => ({
    subject: `Promotion spéciale - ${book.titre}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Offre spéciale, ${user.prenom} !</h2>
        <p>Un livre de votre bibliothèque est en promotion :</p>
        <div style="border: 1px solid #ddd; padding: 20px; margin: 20px 0; border-radius: 5px;">
          <h3 style="margin-top: 0;">${book.titre}</h3>
          <p><strong>Auteur :</strong> ${book.auteur}</p>
          <p><strong>Prix original :</strong> <span style="text-decoration: line-through;">${book.prix} ${book.devise}</span></p>
          <p><strong>Prix promotionnel :</strong> <span style="color: #dc3545; font-weight: bold;">${book.prixPromotion} ${book.devise}</span></p>
          <p><strong>Promotion valide jusqu'au :</strong> ${new Date(book.dateFinPromotion).toLocaleDateString('fr-FR')}</p>
        </div>
        <p>Profitez de cette offre limitée !</p>
        <p>Cordialement,<br>L'équipe de la Plateforme de Livres</p>
      </div>
    `
  }),

  // Template de suivi de lecture
  readingProgress: (user, data) => ({
    subject: `Votre progression de lecture - ${data.book.titre}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Bonjour ${user.prenom} !</h2>
        <p>Nous suivons votre progression de lecture avec intérêt :</p>
        <div style="border: 1px solid #ddd; padding: 20px; margin: 20px 0; border-radius: 5px;">
          <h3 style="margin-top: 0;">${data.book.titre}</h3>
          <p><strong>Auteur :</strong> ${data.book.auteur}</p>
          <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 15px 0;">
            <p style="margin: 0;"><strong>Votre progression :</strong></p>
            <div style="background-color: #e9ecef; height: 20px; border-radius: 10px; overflow: hidden; margin: 10px 0;">
              <div style="background-color: #007bff; height: 100%; width: ${data.progressPercentage}%; transition: width 0.3s ease;"></div>
            </div>
            <p style="margin: 0; text-align: center; font-weight: bold;">${data.progressPercentage}% terminé</p>
          </div>
        </div>
        <p>Continuez votre lecture ! Vous êtes sur la bonne voie.</p>
        <p>Cordialement,<br>L'équipe de la Plateforme de Livres</p>
      </div>
    `
  }),

  // Template de félicitations pour fin de lecture
  readingCompletion: (user, data) => ({
    subject: `🎉 Félicitations ! Vous avez terminé ${data.book.titre}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #28a745;">🎉 Félicitations ${user.prenom} !</h2>
        <p>Vous avez terminé la lecture de :</p>
        <div style="border: 2px solid #28a745; padding: 20px; margin: 20px 0; border-radius: 5px; background-color: #f8fff9;">
          <h3 style="margin-top: 0; color: #28a745;">${data.book.titre}</h3>
          <p><strong>Auteur :</strong> ${data.book.auteur}</p>
          <p><strong>Date de fin :</strong> ${new Date().toLocaleDateString('fr-FR')}</p>
        </div>
        <p>Nous espérons que vous avez apprécié cette lecture !</p>
        <p>N'hésitez pas à laisser un avis pour aider d'autres lecteurs.</p>
        <p>Cordialement,<br>L'équipe de la Plateforme de Livres</p>
      </div>
    `
  }),

  // Template de recommandations de livres
  bookRecommendations: (user, data) => ({
    subject: `📚 Livres recommandés pour vous`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Bonjour ${user.prenom} !</h2>
        <p>Après avoir lu <strong>${data.book.titre}</strong>, voici nos recommandations :</p>
        <div style="border: 1px solid #ddd; padding: 20px; margin: 20px 0; border-radius: 5px;">
          <h3 style="margin-top: 0;">Livres similaires</h3>
          ${data.similarBooks.map(book => `
            <div style="border-bottom: 1px solid #eee; padding: 10px 0;">
              <h4 style="margin: 0;">${book.titre}</h4>
              <p style="margin: 5px 0;"><strong>Auteur :</strong> ${book.auteur}</p>
              <p style="margin: 5px 0;"><strong>Genre :</strong> ${book.genre}</p>
              <p style="margin: 5px 0;"><strong>Prix :</strong> ${book.prix} ${book.devise}</p>
            </div>
          `).join('')}
        </div>
        <p>Découvrez ces nouvelles lectures !</p>
        <p>Cordialement,<br>L'équipe de la Plateforme de Livres</p>
      </div>
    `
  })
};

// Fonction pour envoyer un email avec template
const sendTemplatedEmail = async (user, templateName, data = {}) => {
  try {
    const template = emailTemplates[templateName];
    if (!template) {
      throw new Error(`Template d'email '${templateName}' non trouvé`);
    }

    const emailContent = template(user, data);
    
    await sendEmail({
      email: user.email,
      subject: emailContent.subject,
      html: emailContent.html
    });

    return true;
  } catch (error) {
    console.error(`Erreur lors de l'envoi de l'email template ${templateName}:`, error);
    throw error;
  }
};

// Fonction pour vérifier la configuration email
const verifyEmailConfig = async () => {
  try {
    await transporter.verify();
    console.log('Configuration email valide');
    return true;
  } catch (error) {
    console.error('Erreur de configuration email:', error);
    return false;
  }
};

module.exports = {
  sendEmail,
  sendTemplatedEmail,
  verifyEmailConfig,
  emailTemplates
}; 