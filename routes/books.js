const express = require('express');
const { body, query, validationResult } = require('express-validator');
const Book = require('../models/Book');
const Review = require('../models/Review');
const { asyncErrorHandler } = require('../middleware/errorHandler');
const { authenticateToken, requireAdmin, checkBookOwnership } = require('../middleware/auth');
const { uploadConfigs } = require('../middleware/upload');

const router = express.Router();

// Validation pour la création/modification de livre
const bookValidation = [
  body('titre')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Le titre doit contenir entre 1 et 200 caractères'),
  
  body('auteur')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('L\'auteur doit contenir entre 1 et 100 caractères'),
  
  body('description')
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage('La description doit contenir entre 10 et 2000 caractères'),
  
  body('genre')
    .isIn(['roman', 'science-fiction', 'fantasy', 'policier', 'historique', 'biographie', 'poésie', 'théâtre', 'essai', 'jeunesse'])
    .withMessage('Genre invalide'),
  
  body('prix')
    .isFloat({ min: 0 })
    .withMessage('Le prix doit être un nombre positif'),
  
  body('nombrePages')
    .isInt({ min: 1 })
    .withMessage('Le nombre de pages doit être un entier positif'),
  
  body('datePublication')
    .isISO8601()
    .withMessage('Date de publication invalide'),
  
  body('droitsAuteur')
    .trim()
    .notEmpty()
    .withMessage('Les droits d\'auteur sont requis')
];

// @route   GET /api/books
// @desc    Obtenir tous les livres avec filtres et pagination
// @access  Public
router.get('/', [
  query('page').optional().isInt({ min: 1 }).withMessage('Page invalide'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limite invalide'),
  query('genre').optional().isIn(['roman', 'science-fiction', 'fantasy', 'policier', 'historique', 'biographie', 'poésie', 'théâtre', 'essai', 'jeunesse']),
  query('minPrice').optional().isFloat({ min: 0 }),
  query('maxPrice').optional().isFloat({ min: 0 }),
  query('sort').optional().isIn(['prix', 'datePublication', 'noteMoyenne', 'nombreVentes', 'titre']),
  query('order').optional().isIn(['asc', 'desc'])
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const {
    page = 1,
    limit = 12,
    genre,
    minPrice,
    maxPrice,
    sort = 'datePublication',
    order = 'desc',
    search,
    langue,
    auteur
  } = req.query;

  // Construire les filtres
  const filters = {
    statut: 'publie',
    estVisible: true
  };

  if (genre) filters.genre = genre;
  if (langue) filters.langue = langue;
  if (auteur) filters.auteur = { $regex: auteur, $options: 'i' };
  if (minPrice || maxPrice) {
    filters.prix = {};
    if (minPrice) filters.prix.$gte = parseFloat(minPrice);
    if (maxPrice) filters.prix.$lte = parseFloat(maxPrice);
  }

  // Recherche textuelle
  if (search) {
    filters.$text = { $search: search };
  }

  // Construire le tri
  const sortOptions = {};
  sortOptions[sort] = order === 'desc' ? -1 : 1;

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);

  // Exécuter la requête
  const books = await Book.find(filters)
    .sort(sortOptions)
    .skip(skip)
    .limit(parseInt(limit))
    .populate('uploader', 'nom prenom')
    .select('-fichierPDF -drm.cleChiffrement');

  // Compter le total
  const total = await Book.countDocuments(filters);

  // Calculer les métadonnées de pagination
  const totalPages = Math.ceil(total / parseInt(limit));
  const hasNextPage = parseInt(page) < totalPages;
  const hasPrevPage = parseInt(page) > 1;

  res.status(200).json({
    success: true,
    data: {
      books,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalItems: total,
        itemsPerPage: parseInt(limit),
        hasNextPage,
        hasPrevPage
      }
    }
  });
}));

// @route   GET /api/books/:id
// @desc    Obtenir un livre par ID
// @access  Public
router.get('/:id', asyncErrorHandler(async (req, res) => {
  const book = await Book.findById(req.params.id)
    .populate('uploader', 'nom prenom')
    .populate('moderateur', 'nom prenom')
    .select('-drm.cleChiffrement');

  if (!book) {
    return res.status(404).json({
      success: false,
      message: 'Livre non trouvé'
    });
  }

  // Vérifier si le livre est publié et visible
  if (book.statut !== 'publie' || !book.estVisible) {
    return res.status(404).json({
      success: false,
      message: 'Livre non trouvé'
    });
  }

  // Obtenir les avis approuvés
  const reviews = await Review.find({
    livre: book._id,
    statut: 'approuve'
  })
  .populate('utilisateur', 'nom prenom avatar')
  .sort({ createdAt: -1 })
  .limit(5);

  // Obtenir les statistiques des avis
  const reviewStats = await Review.getStatistiquesLivre(book._id);

  // Obtenir les livres similaires
  const similarBooks = await book.getLivresSimilaires(4);

  res.status(200).json({
    success: true,
    data: {
      book,
      reviews,
      reviewStats: reviewStats[0] || { nombreAvis: 0, noteMoyenne: 0 },
      similarBooks
    }
  });
}));

// @route   POST /api/books
// @desc    Créer un nouveau livre
// @access  Private (Admin)
router.post('/', authenticateToken, requireAdmin, bookValidation, uploadConfigs.bookUpload, asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const bookData = {
    ...req.body,
    uploader: req.user.id,
    datePublication: new Date(req.body.datePublication)
  };

  // Traiter les fichiers uploadés
  if (req.files) {
    if (req.files.fichierPDF) {
      bookData.fichierPDF = {
        url: req.files.fichierPDF[0].path,
        nomFichier: req.files.fichierPDF[0].originalname,
        taille: req.files.fichierPDF[0].size
      };
    }

    if (req.files.couverture) {
      bookData.couverture = {
        url: req.files.couverture[0].path,
        nomFichier: req.files.couverture[0].originalname,
        taille: req.files.couverture[0].size
      };
    }

    if (req.files.extrait) {
      bookData.extrait = {
        url: req.files.extrait[0].path,
        nomFichier: req.files.extrait[0].originalname,
        taille: req.files.extrait[0].size
      };
    }
  }

  const book = await Book.create(bookData);

  res.status(201).json({
    success: true,
    message: 'Livre créé avec succès',
    data: {
      book
    }
  });
}));

// @route   PUT /api/books/:id
// @desc    Modifier un livre
// @access  Private (Admin)
router.put('/:id', authenticateToken, requireAdmin, bookValidation, uploadConfigs.bookUpload, asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const book = await Book.findById(req.params.id);
  if (!book) {
    return res.status(404).json({
      success: false,
      message: 'Livre non trouvé'
    });
  }

  const updateData = { ...req.body };
  
  // Traiter les fichiers uploadés
  if (req.files) {
    if (req.files.fichierPDF) {
      updateData.fichierPDF = {
        url: req.files.fichierPDF[0].path,
        nomFichier: req.files.fichierPDF[0].originalname,
        taille: req.files.fichierPDF[0].size,
        version: (parseFloat(book.fichierPDF.version) + 0.1).toFixed(1)
      };
    }

    if (req.files.couverture) {
      updateData.couverture = {
        url: req.files.couverture[0].path,
        nomFichier: req.files.couverture[0].originalname,
        taille: req.files.couverture[0].size
      };
    }

    if (req.files.extrait) {
      updateData.extrait = {
        url: req.files.extrait[0].path,
        nomFichier: req.files.extrait[0].originalname,
        taille: req.files.extrait[0].size
      };
    }
  }

  const updatedBook = await Book.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true, runValidators: true }
  );

  res.status(200).json({
    success: true,
    message: 'Livre modifié avec succès',
    data: {
      book: updatedBook
    }
  });
}));

// @route   DELETE /api/books/:id
// @desc    Supprimer un livre
// @access  Private (Admin)
router.delete('/:id', authenticateToken, requireAdmin, asyncErrorHandler(async (req, res) => {
  const book = await Book.findById(req.params.id);
  if (!book) {
    return res.status(404).json({
      success: false,
      message: 'Livre non trouvé'
    });
  }

  // Vérifier s'il y a des achats pour ce livre
  const Purchase = require('../models/Purchase');
  const purchases = await Purchase.find({ livre: book._id });
  
  if (purchases.length > 0) {
    // Marquer comme supprimé au lieu de supprimer physiquement
    book.statut = 'supprime';
    book.estVisible = false;
    await book.save();
    
    return res.status(200).json({
      success: true,
      message: 'Livre marqué comme supprimé (des achats existent)'
    });
  }

  // Supprimer physiquement si aucun achat
  await Book.findByIdAndDelete(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Livre supprimé avec succès'
  });
}));

// @route   GET /api/books/:id/download
// @desc    Télécharger un livre (pour les utilisateurs qui l'ont acheté)
// @access  Private
router.get('/:id/download', authenticateToken, checkBookOwnership, asyncErrorHandler(async (req, res) => {
  const book = await Book.findById(req.params.id);
  if (!book) {
    return res.status(404).json({
      success: false,
      message: 'Livre non trouvé'
    });
  }

  // Incrémenter le compteur de lectures
  await book.incrementerLectures();

  // Générer un lien de téléchargement sécurisé
  const crypto = require('crypto');
  const token = crypto.randomBytes(32).toString('hex');
  const expiration = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 heures

  // Stocker le token temporairement (dans une vraie app, utiliser Redis)
  // Pour l'exemple, on génère juste un lien

  const downloadUrl = `/api/books/${book._id}/file?token=${token}&expires=${expiration.getTime()}`;

  res.status(200).json({
    success: true,
    data: {
      downloadUrl,
      expiresAt: expiration
    }
  });
}));

// @route   GET /api/books/:id/file
// @desc    Servir le fichier PDF du livre
// @access  Private
router.get('/:id/file', authenticateToken, checkBookOwnership, asyncErrorHandler(async (req, res) => {
  const { token, expires } = req.query;
  
  // Vérifier l'expiration du token
  if (Date.now() > parseInt(expires)) {
    return res.status(401).json({
      success: false,
      message: 'Lien de téléchargement expiré'
    });
  }

  const book = await Book.findById(req.params.id);
  if (!book || !book.fichierPDF.url) {
    return res.status(404).json({
      success: false,
      message: 'Fichier non trouvé'
    });
  }

  // Servir le fichier avec protection DRM
  const path = require('path');
  const fs = require('fs');

  const filePath = path.resolve(book.fichierPDF.url);
  
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({
      success: false,
      message: 'Fichier non trouvé sur le serveur'
    });
  }

  // Ajouter un watermark ou appliquer d'autres protections DRM
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${book.fichierPDF.nomFichier}"`);
  res.setHeader('X-User-ID', req.user.id);
  res.setHeader('X-Book-ID', book._id);

  // Streamer le fichier
  const fileStream = fs.createReadStream(filePath);
  fileStream.pipe(res);
}));

// @route   GET /api/books/search/suggestions
// @desc    Obtenir des suggestions de recherche
// @access  Public
router.get('/search/suggestions', [
  query('q').trim().isLength({ min: 2 }).withMessage('Requête de recherche trop courte')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { q } = req.query;

  const suggestions = await Book.find({
    $text: { $search: q },
    statut: 'publie',
    estVisible: true
  })
  .select('titre auteur genre')
  .limit(10)
  .sort({ score: { $meta: 'textScore' } });

  res.status(200).json({
    success: true,
    data: {
      suggestions
    }
  });
}));

// @route   GET /api/books/stats/popular
// @desc    Obtenir les livres les plus populaires
// @access  Public
router.get('/stats/popular', asyncErrorHandler(async (req, res) => {
  const { limit = 10, period = 'month' } = req.query;

  let dateFilter = {};
  const now = new Date();

  switch (period) {
    case 'week':
      dateFilter = { $gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) };
      break;
    case 'month':
      dateFilter = { $gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) };
      break;
    case 'year':
      dateFilter = { $gte: new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000) };
      break;
  }

  const popularBooks = await Book.find({
    statut: 'publie',
    estVisible: true,
    ...(Object.keys(dateFilter).length > 0 && { createdAt: dateFilter })
  })
  .sort({ 'statistiques.nombreVentes': -1, 'statistiques.noteMoyenne': -1 })
  .limit(parseInt(limit))
  .populate('uploader', 'nom prenom')
  .select('-fichierPDF -drm.cleChiffrement');

  res.status(200).json({
    success: true,
    data: {
      books: popularBooks
    }
  });
}));

// @route   GET /api/books/stats/new-releases
// @desc    Obtenir les nouvelles sorties
// @access  Public
router.get('/stats/new-releases', asyncErrorHandler(async (req, res) => {
  const { limit = 10 } = req.query;

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const newReleases = await Book.find({
    statut: 'publie',
    estVisible: true,
    datePublication: { $gte: thirtyDaysAgo }
  })
  .sort({ datePublication: -1 })
  .limit(parseInt(limit))
  .populate('uploader', 'nom prenom')
  .select('-fichierPDF -drm.cleChiffrement');

  res.status(200).json({
    success: true,
    data: {
      books: newReleases
    }
  });
}));

module.exports = router; 