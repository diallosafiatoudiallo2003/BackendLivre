const mongoose = require('mongoose');

// Configuration de la base de données MongoDB Atlas
const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI;

    if (!mongoURI) {
      throw new Error('MONGODB_URI non définie dans les variables d\'environnement');
    }

    const conn = await mongoose.connect(mongoURI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log(`✅ MongoDB Atlas connecté: ${conn.connection.host}`);
    console.log(`📊 Base de données: ${conn.connection.name}`);
  } catch (error) {
    console.error('❌ Erreur de connexion MongoDB Atlas:', error.message);
    
    console.log('\n💡 Solutions possibles :');
    console.log('1. Vérifiez votre URI MongoDB Atlas dans le fichier .env');
    console.log('2. Assurez-vous que votre IP est autorisée dans MongoDB Atlas');
    console.log('3. Vérifiez vos identifiants de connexion');
    console.log('4. Créez un cluster MongoDB Atlas : https://www.mongodb.com/atlas');
    
    process.exit(1);
  }
};

module.exports = connectDB;
