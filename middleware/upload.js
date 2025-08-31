const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

// Configuration du stockage local
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let uploadPath = 'uploads/';
    
    // Créer des dossiers spécifiques selon le type de fichier
    switch (file.fieldname) {
      case 'fichierPDF':
        uploadPath += 'pdfs/';
        break;
      case 'couverture':
        uploadPath += 'covers/';
        break;
      case 'extrait':
        uploadPath += 'extracts/';
        break;
      case 'avatar':
        uploadPath += 'avatars/';
        break;
      default:
        uploadPath += 'misc/';
    }

    // Créer le dossier s'il n'existe pas
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }

    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    // Générer un nom de fichier unique
    const uniqueName = `${uuidv4()}-${Date.now()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

// Filtre pour les types de fichiers autorisés
const fileFilter = (req, file, cb) => {
  // Vérifier le type MIME
  const allowedMimeTypes = {
    'fichierPDF': ['application/pdf'],
    'couverture': ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
    'extrait': ['application/pdf', 'text/plain'],
    'avatar': ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
  };

  const allowedTypes = allowedMimeTypes[file.fieldname] || [];
  
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Type de fichier non autorisé pour ${file.fieldname}. Types autorisés: ${allowedTypes.join(', ')}`), false);
  }
};

// Configuration des limites
const limits = {
  fileSize: {
    'fichierPDF': 50 * 1024 * 1024, // 50MB pour les PDF
    'couverture': 5 * 1024 * 1024,   // 5MB pour les images
    'extrait': 10 * 1024 * 1024,     // 10MB pour les extraits
    'avatar': 2 * 1024 * 1024        // 2MB pour les avatars
  }
};

// Configuration de multer
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // Limite globale de 50MB
    files: 10 // Maximum 10 fichiers par requête
  }
});

// Middleware pour gérer les erreurs d'upload
const handleUploadError = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'Fichier trop volumineux'
      });
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        message: 'Trop de fichiers uploadés'
      });
    }
    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        success: false,
        message: 'Type de fichier non autorisé'
      });
    }
  }

  if (error.message.includes('Type de fichier non autorisé')) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  next(error);
};

// Configuration pour Cloudinary (optionnel)
const cloudinary = require('cloudinary').v2;

// Configuration Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// Fonction pour uploader vers Cloudinary
const uploadToCloudinary = async (file, folder = 'livres') => {
  try {
    const result = await cloudinary.uploader.upload(file.path, {
      folder: folder,
      resource_type: 'auto',
      transformation: [
        { quality: 'auto' },
        { fetch_format: 'auto' }
      ]
    });

    // Supprimer le fichier local après upload vers Cloudinary
    fs.unlinkSync(file.path);

    return {
      url: result.secure_url,
      public_id: result.public_id,
      format: result.format,
      size: result.bytes
    };
  } catch (error) {
    console.error('Erreur upload Cloudinary:', error);
    throw error;
  }
};

// Fonction pour supprimer de Cloudinary
const deleteFromCloudinary = async (publicId) => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    return result;
  } catch (error) {
    console.error('Erreur suppression Cloudinary:', error);
    throw error;
  }
};

// Middleware pour nettoyer les fichiers en cas d'erreur
const cleanupFiles = (req, res, next) => {
  const originalSend = res.send;
  
  res.send = function(data) {
    // Si la réponse n'est pas un succès, supprimer les fichiers uploadés
    if (res.statusCode >= 400 && req.files) {
      Object.values(req.files).flat().forEach(file => {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
    }
    
    originalSend.call(this, data);
  };
  
  next();
};

// Fonction pour valider les dimensions d'image
const validateImageDimensions = (file, minWidth = 200, minHeight = 200) => {
  return new Promise((resolve, reject) => {
    const { createCanvas, loadImage } = require('canvas');
    
    loadImage(file.path)
      .then(img => {
        if (img.width < minWidth || img.height < minHeight) {
          reject(new Error(`Image trop petite. Dimensions minimales: ${minWidth}x${minHeight}px`));
        } else {
          resolve(true);
        }
      })
      .catch(error => {
        reject(error);
      });
  });
};

// Fonction pour redimensionner une image
const resizeImage = async (file, width = 800, height = 600) => {
  const sharp = require('sharp');
  
  try {
    const resizedBuffer = await sharp(file.path)
      .resize(width, height, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();

    // Remplacer le fichier original
    fs.writeFileSync(file.path, resizedBuffer);
    
    return true;
  } catch (error) {
    console.error('Erreur redimensionnement image:', error);
    throw error;
  }
};

// Fonction pour valider un PDF
const validatePDF = (file) => {
  return new Promise((resolve, reject) => {
    const fs = require('fs');
    const buffer = fs.readFileSync(file.path);
    
    // Vérifier les premiers octets pour identifier un PDF
    const pdfHeader = buffer.toString('ascii', 0, 4);
    if (pdfHeader !== '%PDF') {
      reject(new Error('Fichier PDF invalide'));
    } else {
      resolve(true);
    }
  });
};

// Configuration spécifique pour différents types d'upload
const uploadConfigs = {
  // Upload de livre complet
  bookUpload: upload.fields([
    { name: 'fichierPDF', maxCount: 1 },
    { name: 'couverture', maxCount: 1 },
    { name: 'extrait', maxCount: 1 }
  ]),

  // Upload d'avatar utilisateur
  avatarUpload: upload.single('avatar'),

  // Upload de couverture uniquement
  coverUpload: upload.single('couverture'),

  // Upload de PDF uniquement
  pdfUpload: upload.single('fichierPDF')
};

module.exports = {
  upload,
  uploadConfigs,
  handleUploadError,
  cleanupFiles,
  uploadToCloudinary,
  deleteFromCloudinary,
  validateImageDimensions,
  resizeImage,
  validatePDF
}; 