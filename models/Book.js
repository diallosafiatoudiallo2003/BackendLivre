const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
  titre: {
    type: String,
    required: [true, 'Le titre est requis'],
    trim: true,
    maxlength: [200, 'Le titre ne peut pas dépasser 200 caractères']
  },
  auteur: {
    type: String,
    required: [true, 'L\'auteur est requis'],
    trim: true,
    maxlength: [100, 'Le nom de l\'auteur ne peut pas dépasser 100 caractères']
  },
  description: {
    type: String,
    required: [true, 'La description est requise'],
    maxlength: [2000, 'La description ne peut pas dépasser 2000 caractères']
  },
  genre: {
    type: String,
    required: [true, 'Le genre est requis'],
    enum: ['roman', 'science-fiction', 'fantasy', 'policier', 'historique', 'biographie', 'poésie', 'théâtre', 'essai', 'jeunesse']
  },
  langue: {
    type: String,
    required: [true, 'La langue est requise'],
    default: 'français'
  },
  prix: {
    type: Number,
    required: [true, 'Le prix est requis'],
    min: [0, 'Le prix ne peut pas être négatif']
  },
  devise: {
    type: String,
    default: 'GNF',
    enum: ['GNF', 'EUR', 'USD']
  },
  isbn: {
    type: String,
    unique: true,
    sparse: true,
    validate: {
      validator: function(v) {
        return /^(?:ISBN(?:-1[03])?:? )?(?=[0-9X]{10}$|(?=(?:[0-9]+[- ]){3})[- 0-9X]{13}$|97[89][0-9]{10}$|(?=(?:[0-9]+[- ]){4})[- 0-9]{17}$)(?:97[89][- ]?)?[0-9]{1,5}[- ]?[0-9]+[- ]?[0-9]+[- ]?[0-9X]$/.test(v);
      },
      message: 'Format ISBN invalide'
    }
  },
  nombrePages: {
    type: Number,
    required: [true, 'Le nombre de pages est requis'],
    min: [1, 'Le nombre de pages doit être supérieur à 0']
  },
  datePublication: {
    type: Date,
    required: [true, 'La date de publication est requise']
  },
  editeur: {
    type: String,
    trim: true,
    maxlength: [100, 'Le nom de l\'éditeur ne peut pas dépasser 100 caractères']
  },
  collectionName: {
    type: String,
    trim: true,
    maxlength: [100, 'Le nom de la collection ne peut pas dépasser 100 caractères']
  },
  motsCles: [{
    type: String,
    trim: true,
    maxlength: [50, 'Chaque mot-clé ne peut pas dépasser 50 caractères']
  }],
  ageRecommandé: {
    type: Number,
    min: [0, 'L\'âge recommandé ne peut pas être négatif'],
    max: [120, 'L\'âge recommandé ne peut pas dépasser 120 ans']
  },
  niveauDifficulte: {
    type: String,
    enum: ['débutant', 'intermédiaire', 'avancé', 'expert'],
    default: 'intermédiaire'
  },
  // Fichiers
  fichierPDF: {
    url: {
      type: String,
      required: [true, 'Le fichier PDF est requis']
    },
    nomFichier: String,
    taille: Number, // en octets
    version: {
      type: String,
      default: '1.0'
    },
    dateUpload: {
      type: Date,
      default: Date.now
    }
  },
  couverture: {
    url: {
      type: String,
      required: [true, 'La couverture est requise']
    },
    nomFichier: String,
    taille: Number
  },
  extrait: {
    url: String,
    nomFichier: String,
    taille: Number
  },
  // Métadonnées DRM
  drm: {
    actif: {
      type: Boolean,
      default: true
    },
    type: {
      type: String,
      enum: ['filigrane', 'chiffrement', 'diffusion'],
      default: 'filigrane'
    },
    cleChiffrement: String,
    dateExpiration: Date
  },
  // Statistiques
  statistiques: {
    nombreVentes: {
      type: Number,
      default: 0
    },
    nombreLectures: {
      type: Number,
      default: 0
    },
    nombreFavoris: {
      type: Number,
      default: 0
    },
    noteMoyenne: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    nombreAvis: {
      type: Number,
      default: 0
    },
    tempsLectureMoyen: {
      type: Number, // en minutes
      default: 0
    }
  },
  // Statut et visibilité
  statut: {
    type: String,
    enum: ['brouillon', 'en_revision', 'publie', 'suspendu', 'supprime'],
    default: 'brouillon'
  },
  estVisible: {
    type: Boolean,
    default: true
  },
  estPromotion: {
    type: Boolean,
    default: false
  },
  prixPromotion: {
    type: Number,
    min: 0
  },
  dateDebutPromotion: Date,
  dateFinPromotion: Date,
  // Métadonnées système
  uploader: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  moderateur: {
    type: mongoose.Schema.ObjectId,
    ref: 'User'
  },
  dateModeration: Date,
  commentaireModeration: String,
  // Tags et catégorisation
  tags: [{
    type: String,
    trim: true
  }],
  categories: [{
    type: String,
    enum: ['meilleur_vente', 'nouveaute', 'coup_de_coeur', 'selection_editeur']
  }],
  // Informations légales
  droitsAuteur: {
    type: String,
    required: [true, 'Les droits d\'auteur sont requis']
  },
  licence: {
    type: String,
    enum: ['tous_droits_reserves', 'creative_commons', 'domaine_public'],
    default: 'tous_droits_reserves'
  },
  // Métadonnées de contenu
  contenu: {
    type: String,
    enum: ['fiction', 'non_fiction', 'academique', 'technique'],
    default: 'fiction'
  },
  themes: [{
    type: String,
    trim: true
  }],
  personnages: [{
    nom: String,
    description: String
  }],
  lieu: {
    type: String,
    trim: true
  },
  epoque: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

// Index pour optimiser les recherches
bookSchema.index({ titre: 'text', auteur: 'text', description: 'text' });
bookSchema.index({ genre: 1 });
bookSchema.index({ statut: 1 });
bookSchema.index({ estVisible: 1 });
bookSchema.index({ prix: 1 });
bookSchema.index({ 'statistiques.noteMoyenne': -1 });
bookSchema.index({ 'statistiques.nombreVentes': -1 });
bookSchema.index({ datePublication: -1 });
bookSchema.index({ tags: 1 });

// Méthode pour calculer la note moyenne
bookSchema.methods.calculerNoteMoyenne = function() {
  return this.model('Review').aggregate([
    { $match: { livre: this._id } },
    { $group: { _id: null, moyenne: { $avg: '$note' } } }
  ]);
};

// Méthode pour incrémenter le nombre de ventes
bookSchema.methods.incrementerVentes = function() {
  this.statistiques.nombreVentes += 1;
  return this.save();
};

// Méthode pour incrémenter le nombre de lectures
bookSchema.methods.incrementerLectures = function() {
  this.statistiques.nombreLectures += 1;
  return this.save();
};

// Méthode pour vérifier si le livre est en promotion
bookSchema.methods.estEnPromotion = function() {
  const maintenant = new Date();
  return this.estPromotion && 
         this.dateDebutPromotion <= maintenant && 
         this.dateFinPromotion >= maintenant;
};

// Méthode pour obtenir le prix actuel (promotion ou normal)
bookSchema.methods.getPrixActuel = function() {
  return this.estEnPromotion() ? this.prixPromotion : this.prix;
};

// Méthode pour obtenir les livres similaires
bookSchema.methods.getLivresSimilaires = function(limite = 5) {
  return this.model('Book').find({
    _id: { $ne: this._id },
    genre: this.genre,
    statut: 'publie',
    estVisible: true
  })
  .limit(limite)
  .sort({ 'statistiques.noteMoyenne': -1 });
};

// Middleware pour mettre à jour les statistiques avant sauvegarde
bookSchema.pre('save', function(suivant) {
  if (this.isModified('statistiques.nombreAvis')) {
    // Recalculer la note moyenne si le nombre d'avis a changé
    this.calculerNoteMoyenne().then(resultat => {
      if (resultat.length > 0) {
        this.statistiques.noteMoyenne = resultat[0].moyenne;
      }
    });
  }
  suivant();
});

module.exports = mongoose.model('Book', bookSchema); 