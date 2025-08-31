// Configuration de base pour les tests Jest
require('dotenv').config({ path: '.env.test' });

// Configuration globale pour les tests
global.testTimeout = 10000;

// Mock pour les variables d'environnement de test
process.env.NODE_ENV = 'test';
process.env.PORT = 5001;
process.env.JWT_SECRET = 'test_jwt_secret_key_for_testing_purposes_only';
process.env.JWT_EXPIRE = '1h';
process.env.BCRYPT_ROUNDS = 1; // Plus rapide pour les tests

// Mock pour MongoDB (utiliser une base de données de test)
if (!process.env.MONGODB_URI) {
  process.env.MONGODB_URI = 'mongodb://localhost:27017/livres_test';
}

// Configuration pour les tests d'upload
process.env.UPLOAD_PATH = './uploads/test';

// Configuration pour les tests d'email
process.env.EMAIL_HOST = 'smtp.test.com';
process.env.EMAIL_PORT = 587;
process.env.EMAIL_USER = 'test@example.com';
process.env.EMAIL_PASS = 'test_password';

// Configuration pour les tests de paiement
process.env.ORANGE_MONEY_API_KEY = 'test_orange_money_key';
process.env.ORANGE_MONEY_MERCHANT_ID = 'test_merchant_id';
process.env.MOBILE_MONEY_API_KEY = 'test_mobile_money_key';

// Configuration pour Cloudinary
process.env.CLOUDINARY_CLOUD_NAME = 'test_cloud_name';
process.env.CLOUDINARY_API_KEY = 'test_api_key';
process.env.CLOUDINARY_API_SECRET = 'test_api_secret';

// Configuration DRM
process.env.DRM_SECRET_KEY = 'test_drm_secret_key';

// Fonctions utilitaires pour les tests
global.createTestUser = (userData = {}) => {
  return {
    nom: userData.nom || 'Test',
    prenom: userData.prenom || 'User',
    email: userData.email || 'test@example.com',
    password: userData.password || 'TestPassword123!',
    role: userData.role || 'lecteur',
    emailVerifie: userData.emailVerifie !== undefined ? userData.emailVerifie : true
  };
};

global.createTestBook = (bookData = {}) => {
  return {
    titre: bookData.titre || 'Test Book',
    auteur: bookData.auteur || 'Test Author',
    description: bookData.description || 'Test description',
    genre: bookData.genre || 'roman',
    langue: bookData.langue || 'français',
    prix: bookData.prix || 9.99,
    devise: bookData.devise || 'EUR',
    isbn: bookData.isbn || '978-0-123456-47-2',
    nombrePages: bookData.nombrePages || 200,
    statut: bookData.statut || 'approuve',
    estVisible: bookData.estVisible !== undefined ? bookData.estVisible : true
  };
};

global.createTestPurchase = (purchaseData = {}) => {
  return {
    utilisateur: purchaseData.utilisateur || '60f7b3b3b3b3b3b3b3b3b3b3',
    livre: purchaseData.livre || '60f7b3b3b3b3b3b3b3b3b3b4',
    prix: purchaseData.prix || 9.99,
    devise: purchaseData.devise || 'EUR',
    methodePaiement: purchaseData.methodePaiement || 'orange_money',
    statutPaiement: purchaseData.statutPaiement || 'en_attente'
  };
};

global.createTestReview = (reviewData = {}) => {
  return {
    utilisateur: reviewData.utilisateur || '60f7b3b3b3b3b3b3b3b3b3b3',
    livre: reviewData.livre || '60f7b3b3b3b3b3b3b3b3b3b4',
    note: reviewData.note || 4,
    titre: reviewData.titre || 'Test Review',
    commentaire: reviewData.commentaire || 'Test comment for the book',
    statut: reviewData.statut || 'approuve'
  };
};

// Fonction pour nettoyer les données de test
global.cleanupTestData = async () => {
  // Cette fonction sera implémentée dans les tests spécifiques
  // pour nettoyer les données de test après chaque test
};

// Configuration des timeouts
jest.setTimeout(global.testTimeout);

// Gestion des erreurs non capturées
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
}); 