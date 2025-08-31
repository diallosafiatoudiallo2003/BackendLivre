const express = require('express');
const { body, validationResult } = require('express-validator');
const { sendEmail, sendTemplatedEmail, verifyEmailConfig } = require('../utils/sendEmail');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { asyncErrorHandler } = require('../middleware/errorHandler');

const router = express.Router();

// @route   POST /api/test-email/send
// @desc    Tester l'envoi d'email simple
// @access  Admin only
router.post('/send', [
  authenticateToken,
  requireAdmin,
  body('email').isEmail().withMessage('Email invalide'),
  body('subject').notEmpty().withMessage('Sujet requis'),
  body('message').notEmpty().withMessage('Message requis')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { email, subject, message } = req.body;

  try {
    const result = await sendEmail({
      email,
      subject,
      message
    });

    res.json({
      success: true,
      message: 'Email envoyé avec succès',
      data: {
        messageId: result.messageId,
        email,
        subject
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de l\'envoi de l\'email',
      error: error.message
    });
  }
}));

// @route   POST /api/test-email/template
// @desc    Tester l'envoi d'email avec template
// @access  Admin only
router.post('/template', [
  authenticateToken,
  requireAdmin,
  body('email').isEmail().withMessage('Email invalide'),
  body('templateName').isIn(['verificationEmail', 'resetPasswordEmail', 'purchaseConfirmation', 'newBookNotification', 'promotionNotification']).withMessage('Template invalide'),
  body('userData').isObject().withMessage('Données utilisateur requises')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { email, templateName, userData, templateData } = req.body;

  try {
    // Créer un objet utilisateur pour le template
    const user = {
      email,
      ...userData
    };

    await sendTemplatedEmail(user, templateName, templateData || {});

    res.json({
      success: true,
      message: `Email template '${templateName}' envoyé avec succès`,
      data: {
        email,
        templateName,
        userData
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de l\'envoi de l\'email template',
      error: error.message
    });
  }
}));

// @route   GET /api/test-email/verify
// @desc    Vérifier la configuration email
// @access  Admin only
router.get('/verify', [
  authenticateToken,
  requireAdmin
], asyncErrorHandler(async (req, res) => {
  try {
    const isValid = await verifyEmailConfig();
    
    res.json({
      success: true,
      message: isValid ? 'Configuration email valide' : 'Configuration email invalide',
      data: {
        isValid,
        config: {
          host: process.env.EMAIL_HOST,
          port: process.env.EMAIL_PORT,
          user: process.env.EMAIL_USER ? 'Configuré' : 'Non configuré'
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la vérification de la configuration',
      error: error.message
    });
  }
}));

// @route   POST /api/test-email/test-config
// @desc    Tester la configuration email avec détails
// @access  Admin only
router.post('/test-config', [
  authenticateToken,
  requireAdmin
], asyncErrorHandler(async (req, res) => {
  try {
    console.log('Configuration email actuelle:');
    console.log('EMAIL_HOST:', process.env.EMAIL_HOST);
    console.log('EMAIL_PORT:', process.env.EMAIL_PORT);
    console.log('EMAIL_USER:', process.env.EMAIL_USER ? 'Configuré' : 'Non configuré');
    console.log('EMAIL_PASS:', process.env.EMAIL_PASS ? 'Configuré' : 'Non configuré');

    // Vérifier la configuration
    const isValid = await verifyEmailConfig();
    
    if (isValid) {
      // Tester l'envoi d'un email de test
      try {
        const testResult = await sendEmail({
          email: process.env.EMAIL_USER, // Envoyer à soi-même
          subject: 'Test de configuration email',
          message: 'Ceci est un test de configuration email. Si vous recevez cet email, la configuration est correcte.'
        });

        res.json({
          success: true,
          message: 'Configuration email valide et test réussi',
          data: {
            isValid,
            testEmailSent: true,
            messageId: testResult.messageId,
            config: {
              host: process.env.EMAIL_HOST,
              port: process.env.EMAIL_PORT,
              user: process.env.EMAIL_USER ? 'Configuré' : 'Non configuré'
            }
          }
        });
      } catch (sendError) {
        res.json({
          success: false,
          message: 'Configuration valide mais échec de l\'envoi',
          data: {
            isValid,
            testEmailSent: false,
            config: {
              host: process.env.EMAIL_HOST,
              port: process.env.EMAIL_PORT,
              user: process.env.EMAIL_USER ? 'Configuré' : 'Non configuré'
            },
            error: sendError.message
          }
        });
      }
    } else {
      res.json({
        success: false,
        message: 'Configuration email invalide',
        data: {
          isValid,
          testEmailSent: false,
          config: {
            host: process.env.EMAIL_HOST,
            port: process.env.EMAIL_PORT,
            user: process.env.EMAIL_USER ? 'Configuré' : 'Non configuré'
          }
        }
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors du test de configuration',
      error: error.message
    });
  }
}));

module.exports = router;
