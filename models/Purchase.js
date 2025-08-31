const mongoose = require('mongoose');

const purchaseSchema = new mongoose.Schema({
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
  prix: {
    type: Number,
    required: [true, 'Le prix est requis'],
    min: [0, 'Le prix ne peut pas être négatif']
  },
  devise: {
    type: String,
    default: 'XOF',
    enum: ['XOF', 'EUR', 'USD']
  },
  methodePaiement: {
    type: String,
    required: [true, 'La méthode de paiement est requise'],
    enum: ['orange_money', 'mobile_money']
  },
  statutPaiement: {
    type: String,
    enum: ['en_attente', 'en_cours', 'complete', 'echoue', 'annule', 'rembourse'],
    default: 'en_attente'
  },
  referencePaiement: {
    type: String,
    required: [true, 'La référence de paiement est requise'],
    unique: true
  },
  transactionId: {
    type: String,
    unique: true,
    sparse: true
  },
  // Informations de paiement
  paiement: {
    montant: {
      type: Number,
      required: true
    },
    frais: {
      type: Number,
      default: 0
    },
    montantTotal: {
      type: Number,
      required: true
    },
    datePaiement: Date,
    operateur: {
      type: String,
      enum: ['orange_money', 'mtn_money', 'moov_money', 'autre']
    },
    numeroTelephone: String,
    emailPaiement: String
  },
  // Informations de livraison
  livraison: {
    methode: {
      type: String,
      enum: ['telechargement', 'email', 'streaming'],
      default: 'telechargement'
    },
    statut: {
      type: String,
      enum: ['en_attente', 'livre', 'echec'],
      default: 'en_attente'
    },
    dateLivraison: Date,
    lienTelechargement: String,
    nombreTentatives: {
      type: Number,
      default: 0
    },
    derniereTentative: Date
  },
  // Informations de facturation
  facturation: {
    numeroFacture: {
      type: String,
      unique: true
    },
    dateFacture: {
      type: Date,
      default: Date.now
    },
    adresseFacturation: {
      nom: String,
      adresse: String,
      ville: String,
      pays: String,
      codePostal: String
    },
    tva: {
      type: Number,
      default: 0
    },
    montantTva: {
      type: Number,
      default: 0
    }
  },
  // Informations de sécurité
  securite: {
    ipAdresse: String,
    userAgent: String,
    localisation: {
      pays: String,
      ville: String,
      coordonnees: {
        latitude: Number,
        longitude: Number
      }
    },
    signatureNumerique: String,
    hashTransaction: String
  },
  // Métadonnées
  metadata: {
    source: {
      type: String,
      enum: ['web', 'mobile', 'api'],
      default: 'web'
    },
    campagne: String,
    codePromo: String,
    reduction: {
      type: Number,
      default: 0
    },
    notes: String
  },
  // Historique des statuts
  historiqueStatuts: [{
    statut: {
      type: String,
      enum: ['en_attente', 'en_cours', 'complete', 'echoue', 'annule', 'rembourse']
    },
    date: {
      type: Date,
      default: Date.now
    },
    raison: String,
    utilisateur: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    }
  }],
  // Informations de remboursement
  remboursement: {
    demande: {
      type: Boolean,
      default: false
    },
    dateDemande: Date,
    raison: String,
    statut: {
      type: String,
      enum: ['en_attente', 'approuve', 'refuse', 'traite'],
      default: 'en_attente'
    },
    montantRembourse: Number,
    dateRemboursement: Date,
    methodeRemboursement: String
  }
}, {
  timestamps: true
});

// Index pour optimiser les recherches
purchaseSchema.index({ utilisateur: 1 });
purchaseSchema.index({ livre: 1 });
purchaseSchema.index({ statutPaiement: 1 });
purchaseSchema.index({ referencePaiement: 1 });
purchaseSchema.index({ transactionId: 1 });
purchaseSchema.index({ 'facturation.numeroFacture': 1 });
purchaseSchema.index({ createdAt: -1 });

// Middleware pour générer automatiquement le numéro de facture
purchaseSchema.pre('save', async function(next) {
  if (this.isNew && !this.facturation.numeroFacture) {
    const count = await this.constructor.countDocuments();
    this.facturation.numeroFacture = `FACT-${Date.now()}-${count + 1}`;
  }
  
  // Ajouter le statut actuel à l'historique
  if (this.isModified('statutPaiement')) {
    this.historiqueStatuts.push({
      statut: this.statutPaiement,
      date: new Date(),
      raison: this.isModified('remboursement.statut') ? 'Remboursement' : 'Mise à jour automatique'
    });
  }
  
  next();
});

// Méthode pour calculer le montant total
purchaseSchema.methods.calculerMontantTotal = function() {
  return this.paiement.montant + this.paiement.frais + this.facturation.montantTva;
};

// Méthode pour vérifier si l'achat peut être remboursé
purchaseSchema.methods.peutEtreRembourse = function() {
  const maintenant = new Date();
  const dateAchat = new Date(this.createdAt);
  const differenceJours = (maintenant - dateAchat) / (1000 * 60 * 60 * 24);
  
  return this.statutPaiement === 'complete' && 
         !this.remboursement.demande && 
         differenceJours <= 30; // Politique de remboursement de 30 jours
};

// Méthode pour demander un remboursement
purchaseSchema.methods.demanderRemboursement = function(raison) {
  if (this.peutEtreRembourse()) {
    this.remboursement.demande = true;
    this.remboursement.dateDemande = new Date();
    this.remboursement.raison = raison;
    this.remboursement.statut = 'en_attente';
    
    return this.save();
  }
  
  throw new Error('Cet achat ne peut pas être remboursé');
};

// Méthode pour traiter un remboursement
purchaseSchema.methods.traiterRemboursement = function(statut, montantRembourse = null) {
  this.remboursement.statut = statut;
  
  if (statut === 'approuve' && montantRembourse) {
    this.remboursement.montantRembourse = montantRembourse;
    this.remboursement.dateRemboursement = new Date();
    this.statutPaiement = 'rembourse';
  }
  
  return this.save();
};

// Méthode pour générer un lien de téléchargement sécurisé
purchaseSchema.methods.genererLienTelechargement = function() {
  const crypto = require('crypto');
  const token = crypto.randomBytes(32).toString('hex');
  const expiration = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 heures
  
  this.livraison.lienTelechargement = `/api/purchases/${this._id}/download?token=${token}&expires=${expiration.getTime()}`;
  this.livraison.statut = 'livre';
  this.livraison.dateLivraison = new Date();
  
  return this.save();
};

// Méthode statique pour obtenir les statistiques de ventes
purchaseSchema.statics.getStatistiquesVentes = async function(debut, fin) {
  const matchStage = {};
  if (debut && fin) {
    matchStage.createdAt = {
      $gte: new Date(debut),
      $lte: new Date(fin)
    };
  }
  
  return this.aggregate([
    { $match: { ...matchStage, statutPaiement: 'complete' } },
    {
      $group: {
        _id: null,
        totalVentes: { $sum: 1 },
        totalRevenus: { $sum: '$paiement.montantTotal' },
        moyennePrix: { $avg: '$paiement.montantTotal' }
      }
    }
  ]);
};

// Méthode statique pour obtenir les livres les plus vendus
purchaseSchema.statics.getLivresPlusVendus = async function(limit = 10) {
  return this.aggregate([
    { $match: { statutPaiement: 'complete' } },
    {
      $group: {
        _id: '$livre',
        nombreVentes: { $sum: 1 },
        totalRevenus: { $sum: '$paiement.montantTotal' }
      }
    },
    { $sort: { nombreVentes: -1 } },
    { $limit: limit },
    {
      $lookup: {
        from: 'books',
        localField: '_id',
        foreignField: '_id',
        as: 'livre'
      }
    },
    { $unwind: '$livre' }
  ]);
};

module.exports = mongoose.model('Purchase', purchaseSchema); 