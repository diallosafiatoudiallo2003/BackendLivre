const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  utilisateur: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: [true, 'L\'utilisateur est requis']
  },
  livre: {
    type: mongoose.Schema.ObjectId,
    ref: 'Book',
    required: [true, 'Le livre est requis']
  },
  note: {
    type: Number,
    required: [true, 'La note est requise'],
    min: [1, 'La note doit être comprise entre 1 et 5'],
    max: [5, 'La note doit être comprise entre 1 et 5']
  },
  titre: {
    type: String,
    required: [true, 'Le titre de l\'avis est requis'],
    trim: true,
    maxlength: [100, 'Le titre ne peut pas dépasser 100 caractères']
  },
  commentaire: {
    type: String,
    required: [true, 'Le commentaire est requis'],
    trim: true,
    maxlength: [1000, 'Le commentaire ne peut pas dépasser 1000 caractères']
  },
  // Critères détaillés
  criteres: {
    qualiteEcriture: {
      type: Number,
      min: 1,
      max: 5
    },
    originalite: {
      type: Number,
      min: 1,
      max: 5
    },
    rythme: {
      type: Number,
      min: 1,
      max: 5
    },
    personnages: {
      type: Number,
      min: 1,
      max: 5
    },
    intrigue: {
      type: Number,
      min: 1,
      max: 5
    }
  },
  // Statut et modération
  statut: {
    type: String,
    enum: ['en_attente', 'approuve', 'rejete', 'signale'],
    default: 'en_attente'
  },
  moderateur: {
    type: mongoose.Schema.ObjectId,
    ref: 'User'
  },
  dateModeration: Date,
  raisonRejet: String,
  // Interactions sociales
  likes: [{
    utilisateur: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    },
    date: {
      type: Date,
      default: Date.now
    }
  }],
  dislikes: [{
    utilisateur: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    },
    date: {
      type: Date,
      default: Date.now
    }
  }],
  // Signalements
  signalements: [{
    utilisateur: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    },
    raison: {
      type: String,
      enum: ['inapproprié', 'spam', 'offensant', 'faux', 'autre']
    },
    description: String,
    date: {
      type: Date,
      default: Date.now
    },
    statut: {
      type: String,
      enum: ['en_attente', 'traite', 'ignore'],
      default: 'en_attente'
    }
  }],
  // Métadonnées
  metadata: {
    tempsLecture: Number, // en minutes
    dateLecture: Date,
    plateforme: {
      type: String,
      enum: ['web', 'mobile', 'tablette'],
      default: 'web'
    },
    langue: {
      type: String,
      default: 'français'
    }
  },
  // Historique des modifications
  historique: [{
    action: {
      type: String,
      enum: ['creation', 'modification', 'moderation', 'signalement']
    },
    date: {
      type: Date,
      default: Date.now
    },
    utilisateur: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    },
    details: String
  }]
}, {
  timestamps: true
});

// Index pour optimiser les recherches
reviewSchema.index({ livre: 1 });
reviewSchema.index({ utilisateur: 1 });
reviewSchema.index({ statut: 1 });
reviewSchema.index({ note: -1 });
reviewSchema.index({ createdAt: -1 });
reviewSchema.index({ livre: 1, utilisateur: 1 }, { unique: true });

// Middleware pour empêcher les avis multiples d'un même utilisateur sur un livre
reviewSchema.pre('save', async function(next) {
  if (this.isNew) {
    const existingReview = await this.constructor.findOne({
      livre: this.livre,
      utilisateur: this.utilisateur
    });
    
    if (existingReview) {
      throw new Error('Vous avez déjà laissé un avis pour ce livre');
    }
  }
  
  // Ajouter l'action à l'historique
  if (this.isNew) {
    this.historique.push({
      action: 'creation',
      date: new Date(),
      utilisateur: this.utilisateur,
      details: 'Avis créé'
    });
  } else if (this.isModified()) {
    this.historique.push({
      action: 'modification',
      date: new Date(),
      utilisateur: this.utilisateur,
      details: 'Avis modifié'
    });
  }
  
  next();
});

// Méthode pour calculer la note moyenne des critères
reviewSchema.methods.calculerNoteMoyenneCriteres = function() {
  const criteres = this.criteres;
  const valeurs = Object.values(criteres).filter(val => val !== undefined && val !== null);
  
  if (valeurs.length === 0) return 0;
  
  return valeurs.reduce((sum, val) => sum + val, 0) / valeurs.length;
};

// Méthode pour ajouter un like
reviewSchema.methods.ajouterLike = function(utilisateurId) {
  const likeExistant = this.likes.find(like => 
    like.utilisateur.toString() === utilisateurId.toString()
  );
  
  if (!likeExistant) {
    this.likes.push({ utilisateur: utilisateurId });
    // Retirer le dislike si présent
    this.dislikes = this.dislikes.filter(dislike => 
      dislike.utilisateur.toString() !== utilisateurId.toString()
    );
    return this.save();
  }
  
  return this;
};

// Méthode pour ajouter un dislike
reviewSchema.methods.ajouterDislike = function(utilisateurId) {
  const dislikeExistant = this.dislikes.find(dislike => 
    dislike.utilisateur.toString() === utilisateurId.toString()
  );
  
  if (!dislikeExistant) {
    this.dislikes.push({ utilisateur: utilisateurId });
    // Retirer le like si présent
    this.likes = this.likes.filter(like => 
      like.utilisateur.toString() !== utilisateurId.toString()
    );
    return this.save();
  }
  
  return this;
};

// Méthode pour signaler un avis
reviewSchema.methods.signaler = function(utilisateurId, raison, description) {
  const signalementExistant = this.signalements.find(signalement => 
    signalement.utilisateur.toString() === utilisateurId.toString() &&
    signalement.statut === 'en_attente'
  );
  
  if (!signalementExistant) {
    this.signalements.push({
      utilisateur: utilisateurId,
      raison,
      description
    });
    
    // Mettre à jour le statut si c'est le premier signalement
    if (this.signalements.length === 1) {
      this.statut = 'signale';
    }
    
    return this.save();
  }
  
  throw new Error('Vous avez déjà signalé cet avis');
};

// Méthode pour modérer un avis
reviewSchema.methods.moderer = function(moderateurId, statut, raisonRejet = null) {
  this.statut = statut;
  this.moderateur = moderateurId;
  this.dateModeration = new Date();
  
  if (statut === 'rejete' && raisonRejet) {
    this.raisonRejet = raisonRejet;
  }
  
  this.historique.push({
    action: 'moderation',
    date: new Date(),
    utilisateur: moderateurId,
    details: `Avis ${statut}${raisonRejet ? `: ${raisonRejet}` : ''}`
  });
  
  return this.save();
};

// Méthode statique pour obtenir les avis les plus utiles
reviewSchema.statics.getAvisUtiles = async function(livreId, limit = 10) {
  return this.find({
    livre: livreId,
    statut: 'approuve'
  })
  .sort({ 
    'likes.length': -1,
    createdAt: -1 
  })
  .limit(limit)
  .populate('utilisateur', 'nom prenom avatar');
};

// Méthode statique pour obtenir les statistiques d'un livre
reviewSchema.statics.getStatistiquesLivre = async function(livreId) {
  return this.aggregate([
    { $match: { livre: new mongoose.Types.ObjectId(livreId), statut: 'approuve' } },
    {
      $group: {
        _id: null,
        nombreAvis: { $sum: 1 },
        noteMoyenne: { $avg: '$note' },
        distributionNotes: {
          $push: '$note'
        }
      }
    },
    {
      $project: {
        nombreAvis: 1,
        noteMoyenne: { $round: ['$noteMoyenne', 1] },
        distributionNotes: 1
      }
    }
  ]);
};

module.exports = mongoose.model('Review', reviewSchema); 