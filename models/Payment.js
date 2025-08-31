const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  achat: {
    type: mongoose.Schema.ObjectId,
    ref: 'Purchase',
    required: [true, 'L\'achat est requis']
  },
  utilisateur: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: [true, 'L\'utilisateur est requis']
  },
  methodePaiement: {
    type: String,
    required: [true, 'La méthode de paiement est requise'],
    enum: ['orange_money', 'mobile_money', 'carte_bancaire']
  },
  montant: {
    type: Number,
    required: [true, 'Le montant est requis'],
    min: [0.01, 'Le montant doit être supérieur à 0']
  },
  devise: {
    type: String,
    required: [true, 'La devise est requise'],
    enum: ['XOF', 'EUR', 'USD'],
    default: 'XOF'
  },
  statut: {
    type: String,
    required: [true, 'Le statut est requis'],
    enum: ['en_attente', 'en_cours', 'complete', 'echoue', 'annule'],
    default: 'en_attente'
  },
  transactionId: {
    type: String,
    unique: true,
    sparse: true
  },
  referencePaiement: {
    type: String,
    unique: true,
    required: [true, 'La référence de paiement est requise']
  },
  detailsPaiement: {
    numeroTelephone: String,
    operateur: String,
    numeroCarte: String,
    typeCarte: String,
    banque: String,
    pays: String
  },
  datePaiement: Date,
  dateAnnulation: Date,
  raisonEchec: String,
  frais: {
    type: Number,
    default: 0,
    min: 0
  },
  montantTotal: {
    type: Number,
    required: [true, 'Le montant total est requis']
  },
  metadata: {
    userAgent: String,
    ipAddress: String,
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
  historique: [{
    action: {
      type: String,
      enum: ['creation', 'initiation', 'traitement', 'completion', 'echec', 'annulation']
    },
    date: {
      type: Date,
      default: Date.now
    },
    details: String,
    utilisateur: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    }
  }],
  notifications: [{
    type: {
      type: String,
      enum: ['email', 'sms', 'push', 'webhook']
    },
    statut: {
      type: String,
      enum: ['en_attente', 'envoye', 'echoue'],
      default: 'en_attente'
    },
    dateEnvoi: Date,
    details: String
  }]
}, {
  timestamps: true
});

// Index pour optimiser les recherches
paymentSchema.index({ utilisateur: 1 });
paymentSchema.index({ achat: 1 });
paymentSchema.index({ statut: 1 });
paymentSchema.index({ transactionId: 1 });
paymentSchema.index({ referencePaiement: 1 });
paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ methodePaiement: 1 });

// Middleware pour générer automatiquement la référence de paiement
// Désactivé temporairement pour éviter les conflits avec Payment.create()
/*
paymentSchema.pre('save', function(next) {
  // Générer la référence de paiement si pas définie
  if (!this.referencePaiement) {
    this.referencePaiement = `PAY-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
  
  // Calculer le montant total si pas défini
  if (!this.montantTotal) {
    this.montantTotal = this.montant + (this.frais || 0);
  }
  
  // Ajouter l'action à l'historique
  if (this.isNew) {
    this.historique.push({
      action: 'creation',
      date: new Date(),
      details: 'Paiement créé',
      utilisateur: this.utilisateur
    });
  }
  
  next();
});
*/

// Méthode pour traiter le paiement
paymentSchema.methods.traiter = function(transactionId, statut, details = null) {
  this.transactionId = transactionId;
  this.statut = statut;
  this.datePaiement = new Date();
  
  if (details) {
    this.detailsPaiement = { ...this.detailsPaiement, ...details };
  }
  
  this.historique.push({
    action: statut === 'complete' ? 'completion' : 'traitement',
    date: new Date(),
    details: `Paiement ${statut}`,
    utilisateur: this.utilisateur
  });
  
  return this.save();
};

// Méthode pour annuler le paiement
paymentSchema.methods.annuler = function(raison = null) {
  this.statut = 'annule';
  this.dateAnnulation = new Date();
  
  if (raison) {
    this.raisonEchec = raison;
  }
  
  this.historique.push({
    action: 'annulation',
    date: new Date(),
    details: raison || 'Paiement annulé',
    utilisateur: this.utilisateur
  });
  
  return this.save();
};

// Méthode pour échouer le paiement
paymentSchema.methods.echouer = function(raison) {
  this.statut = 'echoue';
  this.raisonEchec = raison;
  
  this.historique.push({
    action: 'echec',
    date: new Date(),
    details: raison,
    utilisateur: this.utilisateur
  });
  
  return this.save();
};

// Méthode statique pour obtenir les statistiques des paiements
paymentSchema.statics.getStatistiques = async function(utilisateurId = null) {
  const match = utilisateurId ? { utilisateur: utilisateurId } : {};
  
  return this.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        totalPaiements: { $sum: 1 },
        montantTotal: { $sum: '$montantTotal' },
        montantMoyen: { $avg: '$montantTotal' },
        paiementsReussis: {
          $sum: { $cond: [{ $eq: ['$statut', 'complete'] }, 1, 0] }
        },
        paiementsEchoues: {
          $sum: { $cond: [{ $eq: ['$statut', 'echoue'] }, 1, 0] }
        },
        paiementsEnAttente: {
          $sum: { $cond: [{ $eq: ['$statut', 'en_attente'] }, 1, 0] }
        }
      }
    }
  ]);
};

// Méthode statique pour obtenir les paiements par méthode
paymentSchema.statics.getPaiementsParMethode = async function(utilisateurId = null) {
  const match = utilisateurId ? { utilisateur: utilisateurId } : {};
  
  return this.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$methodePaiement',
        nombre: { $sum: 1 },
        montantTotal: { $sum: '$montantTotal' },
        montantMoyen: { $avg: '$montantTotal' }
      }
    },
    { $sort: { nombre: -1 } }
  ]);
};

module.exports = mongoose.model('Payment', paymentSchema);
