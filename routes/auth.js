const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const asyncHandler = require('express-async-handler');
const User = require('../models/User');
const { sendEmail } = require('../utils/sendEmail');

const router = express.Router();

// @desc    Inscription d'un nouvel utilisateur
// @route   POST /api/auth/register
// @access  Public
router.post('/register', [
  body('nom').trim().isLength({ min: 2, max: 50 }).withMessage('Le nom doit contenir entre 2 et 50 caractères'),
  body('prenom').trim().isLength({ min: 2, max: 50 }).withMessage('Le prénom doit contenir entre 2 et 50 caractères'),
  body('email').isEmail().normalizeEmail().withMessage('Email invalide'),
  body('password').isLength({ min: 6 }).withMessage('Le mot de passe doit contenir au moins 6 caractères'),
  body('role').optional().isIn(['lecteur', 'admin']).withMessage('Rôle invalide')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: errors.array()
    });
  }

  const { nom, prenom, email, password, role = 'lecteur' } = req.body;

  // Vérifier si l'utilisateur existe déjà
  const userExists = await User.findOne({ email });
  if (userExists) {
    return res.status(400).json({
      success: false,
      message: 'Un utilisateur avec cet email existe déjà'
    });
  }

  // Créer l'utilisateur
  const user = await User.create({
    nom,
    prenom,
    email,
    password,
    role
  });

  // Générer le token JWT
  const token = user.getSignedJwtToken();

  // Envoyer email de vérification si nécessaire
  if (process.env.NODE_ENV === 'production') {
    try {
      await sendEmail({
        email: user.email,
        subject: 'Bienvenue sur notre plateforme de livres',
        message: `Bonjour ${user.prenom}, votre compte a été créé avec succès!`
      });
    } catch (error) {
      console.error('Erreur envoi email:', error);
    }
  }

  res.status(201).json({
    success: true,
    message: 'Utilisateur créé avec succès',
    data: {
      user: {
        id: user._id,
        nom: user.nom,
        prenom: user.prenom,
        email: user.email,
        role: user.role
      },
      token
    }
  });
}));

// @desc    Connexion utilisateur
// @route   POST /api/auth/login
// @access  Public
router.post('/login', [
  body('email').isEmail().normalizeEmail().withMessage('Email invalide'),
  body('password').notEmpty().withMessage('Le mot de passe est requis')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: errors.array()
    });
  }

  const { email, password } = req.body;

  // Vérifier si l'utilisateur existe
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    return res.status(401).json({
      success: false,
      message: 'Email ou mot de passe incorrect'
    });
  }

  // Vérifier le mot de passe
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    return res.status(401).json({
      success: false,
      message: 'Email ou mot de passe incorrect'
    });
  }

  // Vérifier si le compte est actif
  if (!user.isActive) {
    return res.status(401).json({
      success: false,
      message: 'Votre compte a été désactivé'
    });
  }

  // Mettre à jour la dernière connexion
  user.lastLogin = new Date();
  await user.save();

  // Générer le token JWT
  const token = user.getSignedJwtToken();

  res.json({
    success: true,
    message: 'Connexion réussie',
    data: {
      user: {
        id: user._id,
        nom: user.nom,
        prenom: user.prenom,
        email: user.email,
        role: user.role,
        isEmailVerified: user.isEmailVerified
      },
      token
    }
  });
}));

// @desc    Obtenir le profil de l'utilisateur connecté
// @route   GET /api/auth/me
// @access  Private
router.get('/me', asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  
  res.json({
    success: true,
    data: {
      user: {
        id: user._id,
        nom: user.nom,
        prenom: user.prenom,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
        isEmailVerified: user.isEmailVerified,
        lastLogin: user.lastLogin,
        preferences: user.preferences
      }
    }
  });
}));

// @desc    Déconnexion (invalider le token)
// @route   POST /api/auth/logout
// @access  Private
router.post('/logout', asyncHandler(async (req, res) => {
  // Dans une implémentation plus avancée, vous pourriez ajouter le token à une liste noire
  res.json({
    success: true,
    message: 'Déconnexion réussie'
  });
}));

// @desc    Réinitialiser le mot de passe
// @route   POST /api/auth/forgot-password
// @access  Public
router.post('/forgot-password', [
  body('email').isEmail().normalizeEmail().withMessage('Email invalide')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Email invalide',
      errors: errors.array()
    });
  }

  const { email } = req.body;
  const user = await User.findOne({ email });

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Aucun utilisateur trouvé avec cet email'
    });
  }

  // Générer le token de réinitialisation
  const resetToken = user.getResetPasswordToken();
  await user.save();

  // Envoyer l'email de réinitialisation
  try {
    await sendEmail({
      email: user.email,
      subject: 'Réinitialisation de mot de passe',
      message: `Votre token de réinitialisation: ${resetToken}`
    });

    res.json({
      success: true,
      message: 'Email de réinitialisation envoyé'
    });
  } catch (error) {
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    return res.status(500).json({
      success: false,
      message: 'Erreur lors de l\'envoi de l\'email'
    });
  }
}));

// @desc    Réinitialiser le mot de passe avec token
// @route   PUT /api/auth/reset-password/:resetToken
// @access  Public
router.put('/reset-password/:resetToken', [
  body('password').isLength({ min: 6 }).withMessage('Le mot de passe doit contenir au moins 6 caractères')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Mot de passe invalide',
      errors: errors.array()
    });
  }

  const { resetToken } = req.params;
  const { password } = req.body;

  // Trouver l'utilisateur avec le token valide
  const user = await User.findOne({
    resetPasswordToken: resetToken,
    resetPasswordExpire: { $gt: Date.now() }
  });

  if (!user) {
    return res.status(400).json({
      success: false,
      message: 'Token de réinitialisation invalide ou expiré'
    });
  }

  // Mettre à jour le mot de passe
  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();

  res.json({
    success: true,
    message: 'Mot de passe mis à jour avec succès'
  });
}));

module.exports = router; 