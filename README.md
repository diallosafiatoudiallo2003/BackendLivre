# 📚 Plateforme de Livres Numériques - Backend

Une plateforme innovante et sécurisée pour la vente, l'achat et la lecture de livres numériques en ligne, conçue pour soutenir les auteurs indépendants et assurer une protection avancée des droits d'auteur.

## 🚀 Fonctionnalités

### Pour les Lecteurs
- **Gestion de compte** : Inscription, connexion, vérification email, réinitialisation de mot de passe
- **Recherche avancée** : Recherche par titre, auteur, genre, mots-clés avec suggestions
- **Achat sécurisé** : Intégration Orange Money, Mobile Money, cartes bancaires
- **Lecture intégrée** : Lecteur PDF avec progression de lecture
- **Système de notation** : Notes et commentaires détaillés avec modération
- **Bibliothèque personnelle** : Gestion des livres achetés et favoris
- **Statistiques personnelles** : Suivi de la progression de lecture

### Pour les Administrateurs
- **Dashboard complet** : Statistiques en temps réel, ventes, utilisateurs
- **Gestion des utilisateurs** : Création, modification, suppression, rôles
- **Upload de livres** : Gestion des fichiers PDF, couvertures, extraits
- **Modération de contenu** : Validation des livres et avis
- **Gestion des prix** : Prix dynamiques, promotions, remises
- **Suivi des ventes** : Rapports détaillés, analytics
- **Gestion des remboursements** : Traitement des demandes de remboursement

## 🛠️ Technologies Utilisées

### Backend
- **Node.js** : Runtime JavaScript
- **Express.js** : Framework web
- **MongoDB Atlas** : Base de données cloud
- **Mongoose** : ODM pour MongoDB
- **JWT** : Authentification sécurisée
- **bcryptjs** : Hachage des mots de passe
- **Multer** : Gestion des uploads de fichiers
- **Cloudinary** : Stockage cloud des fichiers
- **Nodemailer** : Envoi d'emails
- **Joi/express-validator** : Validation des données

### Sécurité
- **Helmet** : Sécurité des en-têtes HTTP
- **Rate Limiting** : Protection contre les attaques par déni de service
- **CORS** : Configuration des origines autorisées
- **XSS Protection** : Protection contre les attaques XSS
- **CSRF Protection** : Protection contre les attaques CSRF
- **Input Sanitization** : Nettoyage des entrées utilisateur

## 📁 Structure du Projet

```
BackendLivre/
├── models/                 # Modèles Mongoose
│   ├── User.js            # Modèle utilisateur
│   ├── Book.js            # Modèle livre
│   ├── Purchase.js        # Modèle achat
│   └── Review.js          # Modèle avis
├── routes/                # Routes API
│   ├── auth.js            # Authentification
│   ├── users.js           # Gestion utilisateurs
│   ├── books.js           # Gestion livres
│   ├── purchases.js       # Gestion achats
│   ├── payments.js        # Gestion paiements
│   ├── reviews.js         # Gestion avis
│   └── admin.js           # Administration
├── middleware/            # Middlewares
│   ├── auth.js            # Authentification JWT
│   ├── errorHandler.js    # Gestion d'erreurs
│   └── upload.js          # Gestion uploads
├── utils/                 # Utilitaires
│   └── email.js           # Configuration email
├── uploads/               # Fichiers uploadés
├── server.js              # Point d'entrée
├── package.json           # Dépendances
├── .env.example           # Variables d'environnement
└── README.md              # Documentation
```

## 🚀 Installation et Configuration

### Prérequis
- Node.js (v16 ou supérieur)
- MongoDB Atlas (compte gratuit)
- Compte Cloudinary (optionnel)

### Installation

1. **Cloner le repository**
```bash
git clone <repository-url>
cd BackendLivre
```

2. **Installer les dépendances**
```bash
npm install
```

3. **Configuration des variables d'environnement**
```bash
cp .env.example .env
```

4. **Lancer le serveur**
```bash
# Développement
npm run dev

# Production
npm start
```

## 📚 API Documentation

### Authentification

#### POST /api/auth/register
Inscription d'un nouvel utilisateur
```json
{
  "nom": "Doe",
  "prenom": "John",
  "email": "john@example.com",
  "password": "MotDePasse123!",
  "confirmPassword": "MotDePasse123!"
}
```

#### POST /api/auth/login
Connexion utilisateur
```json
{
  "email": "john@example.com",
  "password": "MotDePasse123!"
}
```

### Livres

#### GET /api/books
Récupérer tous les livres avec filtres
```
GET /api/books?page=1&limit=10&genre=roman&search=harry
```

### Achats

#### POST /api/purchases
Créer un nouvel achat
```json
{
  "bookId": "60f7b3b3b3b3b3b3b3b3b3b3",
  "methodePaiement": "orange_money"
}
```

## 🔒 Sécurité

- JWT avec refresh tokens
- Hachage bcrypt des mots de passe
- Vérification email obligatoire
- Rate limiting sur les tentatives de connexion
- Protection XSS et CSRF
- Validation stricte des entrées
- DRM pour les fichiers PDF

## 🚀 Déploiement

### Variables d'environnement de production
```env
NODE_ENV=production
PORT=5000
MONGODB_URI=mongodb+srv://...
JWT_SECRET=secret_tres_securise_production
```

### Commandes de déploiement
```bash
# Build pour production
npm run build

# Démarrage en production
npm start

# Avec PM2
pm2 start server.js --name "livres-backend"
```

## 📞 Support

Pour toute question ou problème :
- Email : support@livres-platform.com
- Issues : [GitHub Issues](https://github.com/username/livres-backend/issues)

---

**Développé avec ❤️ pour la communauté des lecteurs et auteurs** 