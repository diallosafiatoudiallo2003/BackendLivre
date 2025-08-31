const jwt = require('jsonwebtoken');
const User = require('../models/User');
const asyncHandler = require('express-async-handler');

// Middleware pour vérifier le token JWT
const authenticateToken = asyncHandler(async (req, res, next) => {
  let token;

  // Vérifier si le token est dans les headers Authorization
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }
  // Vérifier si le token est dans les cookies
  else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  // Vérifier si le token existe
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Accès refusé. Token d\'authentification requis.'
    });
  }

  try {
    // Vérifier le token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Récupérer l'utilisateur depuis la base de données
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Token invalide. Utilisateur non trouvé.'
      });
    }

    // Vérifier si l'utilisateur est actif
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Compte utilisateur désactivé.'
      });
    }

    // Ajouter l'utilisateur à l'objet request
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Token invalide.'
      });
    } else if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expiré. Veuillez vous reconnecter.'
      });
    } else {
      return res.status(500).json({
        success: false,
        message: 'Erreur lors de la vérification du token.'
      });
    }
  }
});

// Middleware pour vérifier les rôles
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Utilisateur non authentifié.'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Rôle ${req.user.role} non autorisé à accéder à cette ressource.`
      });
    }

    next();
  };
};

// Middleware spécifique pour les administrateurs
const requireAdmin = authorize('admin');

// Middleware pour vérifier la propriété d'une ressource
const checkOwnership = (model, paramName = 'id') => {
  return asyncHandler(async (req, res, next) => {
    const resourceId = req.params[paramName];
    const userId = req.user._id;

    const resource = await model.findById(resourceId);

    if (!resource) {
      return res.status(404).json({
        success: false,
        message: 'Ressource non trouvée.'
      });
    }

    // Vérifier si l'utilisateur est propriétaire ou admin
    if (resource.utilisateur && resource.utilisateur.toString() !== userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Vous n\'êtes pas autorisé à accéder à cette ressource.'
      });
    }

    // Pour les livres, vérifier l'uploader
    if (resource.uploader && resource.uploader.toString() !== userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Vous n\'êtes pas autorisé à accéder à cette ressource.'
      });
    }

    req.resource = resource;
    next();
  });
};

// Middleware pour vérifier si l'utilisateur a acheté un livre
const checkBookOwnership = asyncHandler(async (req, res, next) => {
  const bookId = req.params.bookId || req.params.id;
  const userId = req.user._id;

  // Vérifier si l'utilisateur a acheté le livre
  const user = await User.findById(userId).populate('bibliotheque.livre');
  
  const hasBook = user.bibliotheque.some(item => 
    item.livre._id.toString() === bookId
  );

  if (!hasBook && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Vous devez acheter ce livre pour y accéder.'
    });
  }

  next();
});

// Middleware pour vérifier l'email vérifié
const requireEmailVerification = (req, res, next) => {
  if (!req.user.emailVerifie) {
    return res.status(403).json({
      success: false,
      message: 'Votre email doit être vérifié pour accéder à cette fonctionnalité.'
    });
  }
  next();
};

// Middleware pour limiter les tentatives de connexion
const rateLimit = require('express-rate-limit');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limite chaque IP à 5 tentatives de connexion par fenêtre
  message: {
    success: false,
    message: 'Trop de tentatives de connexion. Veuillez réessayer dans 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Middleware pour vérifier la session
const checkSession = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Session expirée. Veuillez vous reconnecter.'
    });
  }

  // Mettre à jour la dernière activité
  req.user.lastLogin = new Date();
  await req.user.save();

  next();
});

// Middleware pour vérifier les permissions de modération
const requireModerationPermission = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Permissions de modération requises.'
    });
  }
  next();
};

module.exports = {
  authenticateToken,
  authorize,
  requireAdmin,
  checkOwnership,
  checkBookOwnership,
  requireEmailVerification,
  loginLimiter,
  checkSession,
  requireModerationPermission
}; 