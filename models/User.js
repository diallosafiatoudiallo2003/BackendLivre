const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const userSchema = new mongoose.Schema({
  nom: {
    type: String,
    required: [true, 'Le nom est requis'],
    trim: true,
    maxlength: [50, 'Le nom ne peut pas dépasser 50 caractères']
  },
  prenom: {
    type: String,
    required: [true, 'Le prénom est requis'],
    trim: true,
    maxlength: [50, 'Le prénom ne peut pas dépasser 50 caractères']
  },
  email: {
    type: String,
    required: [true, 'L\'email est requis'],
    unique: true,
    lowercase: true,
    match: [
      /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
      'Veuillez entrer un email valide'
    ]
  },
  password: {
    type: String,
    required: [true, 'Le mot de passe est requis'],
    minlength: [6, 'Le mot de passe doit contenir au moins 6 caractères'],
    select: false
  },
  role: {
    type: String,
    enum: ['lecteur', 'admin'],
    default: 'lecteur'
  },
  avatar: {
    type: String,
    default: 'default-avatar.jpg'
  },
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  emailVerificationToken: String,
  emailVerificationExpire: Date,
  resetPasswordToken: String,
  resetPasswordExpire: Date,
  lastLogin: {
    type: Date,
    default: Date.now
  },
  isActive: {
    type: Boolean,
    default: true
  },
  preferences: {
    genres: [{
      type: String,
      enum: ['roman', 'science-fiction', 'fantasy', 'policier', 'historique', 'biographie', 'poésie', 'théâtre', 'essai', 'jeunesse']
    }],
    langue: {
      type: String,
      default: 'français'
    },
    notifications: {
      email: {
        type: Boolean,
        default: true
      },
      push: {
        type: Boolean,
        default: true
      }
    }
  },
  bibliotheque: [{
    livre: {
      type: mongoose.Schema.ObjectId,
      ref: 'Book'
    },
    dateAchat: {
      type: Date,
      default: Date.now
    },
    progression: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    dernierePage: {
      type: Number,
      default: 1
    }
  }],
  favoris: [{
    type: mongoose.Schema.ObjectId,
    ref: 'Book'
  }],
  historiqueAchats: [{
    livre: {
      type: mongoose.Schema.ObjectId,
      ref: 'Book'
    },
    dateAchat: {
      type: Date,
      default: Date.now
    },
    prix: {
      type: Number,
      required: true
    },
    methodePaiement: {
      type: String,
      enum: ['orange_money', 'mobile_money'],
      required: true
    }
  }]
}, {
  timestamps: true
});

// Index pour optimiser les recherches
userSchema.index({ email: 1 });
userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });

// Middleware pour hasher le mot de passe avant sauvegarde
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) {
    next();
  }

  const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_ROUNDS) || 12);
  this.password = await bcrypt.hash(this.password, salt);
});

// Méthode pour comparer les mots de passe
userSchema.methods.comparePassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Méthode pour générer un token JWT
userSchema.methods.getSignedJwtToken = function() {
  return jwt.sign(
    { 
      id: this._id,
      role: this.role,
      email: this.email
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRE
    }
  );
};

// Méthode pour générer un token de vérification d'email
userSchema.methods.getEmailVerificationToken = function() {
  const verificationToken = crypto.randomBytes(20).toString('hex');

  this.emailVerificationToken = crypto
    .createHash('sha256')
    .update(verificationToken)
    .digest('hex');

  this.emailVerificationExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

  return verificationToken;
};

// Méthode pour générer un token de réinitialisation de mot de passe
userSchema.methods.getResetPasswordToken = function() {
  const resetToken = crypto.randomBytes(20).toString('hex');

  this.resetPasswordToken = crypto
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');

  this.resetPasswordExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

  return resetToken;
};

// Méthode pour ajouter un livre à la bibliothèque
userSchema.methods.ajouterLivreBibliotheque = function(livreId) {
  const livreExistant = this.bibliotheque.find(item => 
    item.livre.toString() === livreId.toString()
  );

  if (!livreExistant) {
    this.bibliotheque.push({
      livre: livreId,
      dateAchat: new Date(),
      progression: 0,
      dernierePage: 1
    });
  }

  return this.save();
};

// Méthode pour mettre à jour la progression de lecture
userSchema.methods.mettreAJourProgression = function(livreId, progression, dernierePage) {
  const livre = this.bibliotheque.find(item => 
    item.livre.toString() === livreId.toString()
  );

  if (livre) {
    livre.progression = progression;
    livre.dernierePage = dernierePage;
    return this.save();
  }

  throw new Error('Livre non trouvé dans la bibliothèque');
};

// Méthode pour ajouter aux favoris
userSchema.methods.ajouterFavori = function(livreId) {
  if (!this.favoris.includes(livreId)) {
    this.favoris.push(livreId);
    return this.save();
  }
  return this;
};

// Méthode pour retirer des favoris
userSchema.methods.retirerFavori = function(livreId) {
  this.favoris = this.favoris.filter(id => id.toString() !== livreId.toString());
  return this.save();
};

module.exports = mongoose.model('User', userSchema); 