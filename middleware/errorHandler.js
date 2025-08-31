const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log de l'erreur pour le débogage
  console.error('Erreur:', {
    message: err.message,
    stack: err.stack,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    timestamp: new Date().toISOString()
  });

  // Erreur Mongoose - ID invalide
  if (err.name === 'CastError') {
    const message = 'Ressource non trouvée';
    error = {
      message,
      statusCode: 404
    };
  }

  // Erreur Mongoose - Validation
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors).map(val => val.message).join(', ');
    error = {
      message,
      statusCode: 400
    };
  }

  // Erreur Mongoose - Duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    const message = `${field} déjà utilisé. Veuillez choisir une autre valeur.`;
    error = {
      message,
      statusCode: 400
    };
  }

  // Erreur JWT
  if (err.name === 'JsonWebTokenError') {
    const message = 'Token invalide';
    error = {
      message,
      statusCode: 401
    };
  }

  // Erreur JWT expiré
  if (err.name === 'TokenExpiredError') {
    const message = 'Token expiré';
    error = {
      message,
      statusCode: 401
    };
  }

  // Erreur de validation Joi
  if (err.isJoi) {
    const message = err.details.map(detail => detail.message).join(', ');
    error = {
      message,
      statusCode: 400
    };
  }

  // Erreur de validation express-validator
  if (err.array) {
    const message = err.array().map(error => error.msg).join(', ');
    error = {
      message,
      statusCode: 400
    };
  }

  // Erreur de fichier upload
  if (err.code === 'LIMIT_FILE_SIZE') {
    const message = 'Fichier trop volumineux';
    error = {
      message,
      statusCode: 400
    };
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    const message = 'Type de fichier non autorisé';
    error = {
      message,
      statusCode: 400
    };
  }

  // Erreur de connexion MongoDB
  if (err.name === 'MongoNetworkError' || err.name === 'MongoTimeoutError') {
    const message = 'Erreur de connexion à la base de données';
    error = {
      message,
      statusCode: 503
    };
  }

  // Erreur de syntaxe JSON
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    const message = 'Format JSON invalide';
    error = {
      message,
      statusCode: 400
    };
  }

  // Erreur de limite de requêtes
  if (err.status === 429) {
    const message = 'Trop de requêtes. Veuillez réessayer plus tard.';
    error = {
      message,
      statusCode: 429
    };
  }

  // Erreur de sécurité
  if (err.name === 'SecurityError') {
    const message = 'Erreur de sécurité détectée';
    error = {
      message,
      statusCode: 403
    };
  }

  // Erreur de paiement
  if (err.name === 'PaymentError') {
    const message = err.message || 'Erreur lors du traitement du paiement';
    error = {
      message,
      statusCode: 400
    };
  }

  // Erreur de DRM
  if (err.name === 'DRMError') {
    const message = 'Erreur de protection des droits d\'auteur';
    error = {
      message,
      statusCode: 403
    };
  }

  // Erreur de fichier manquant
  if (err.code === 'ENOENT') {
    const message = 'Fichier non trouvé';
    error = {
      message,
      statusCode: 404
    };
  }

  // Erreur de permissions
  if (err.code === 'EACCES') {
    const message = 'Permissions insuffisantes';
    error = {
      message,
      statusCode: 403
    };
  }

  // Erreur de quota dépassé (Cloudinary)
  if (err.http_code === 420) {
    const message = 'Quota de stockage dépassé';
    error = {
      message,
      statusCode: 413
    };
  }

  // Erreur d'email
  if (err.code === 'EAUTH' || err.code === 'ECONNECTION') {
    const message = 'Erreur lors de l\'envoi de l\'email';
    error = {
      message,
      statusCode: 500
    };
  }

  // Réponse d'erreur
  res.status(error.statusCode || 500).json({
    success: false,
    error: {
      message: error.message || 'Erreur serveur interne',
      ...(process.env.NODE_ENV === 'development' && {
        stack: err.stack,
        details: err
      })
    },
    timestamp: new Date().toISOString(),
    path: req.originalUrl,
    method: req.method
  });
};

// Middleware pour capturer les erreurs asynchrones
const asyncErrorHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Middleware pour gérer les erreurs non capturées
const unhandledErrorHandler = () => {
  process.on('unhandledRejection', (err, promise) => {
    console.error('Promesse rejetée non gérée:', err);
    console.error('Promesse:', promise);
  });

  process.on('uncaughtException', (err) => {
    console.error('Exception non capturée:', err);
    process.exit(1);
  });
};

module.exports = {
  errorHandler,
  asyncErrorHandler,
  unhandledErrorHandler
}; 