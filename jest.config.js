module.exports = {
  // Environnement de test
  testEnvironment: 'node',
  
  // Répertoires de test
  testMatch: [
    '**/__tests__/**/*.js',
    '**/?(*.)+(spec|test).js'
  ],
  
  // Répertoires à ignorer
  testPathIgnorePatterns: [
    '/node_modules/',
    '/uploads/',
    '/coverage/'
  ],
  
  // Collecte de couverture
  collectCoverage: true,
  collectCoverageFrom: [
    'models/**/*.js',
    'routes/**/*.js',
    'middleware/**/*.js',
    'utils/**/*.js',
    '!**/node_modules/**',
    '!**/coverage/**'
  ],
  
  // Répertoire de couverture
  coverageDirectory: 'coverage',
  
  // Seuils de couverture
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70
    }
  },
  
  // Variables d'environnement pour les tests
  setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],
  
  // Timeout pour les tests
  testTimeout: 10000,
  
  // Verbosité
  verbose: true,
  
  // Nettoyage automatique
  clearMocks: true,
  restoreMocks: true,
  
  // Répertoires de modules
  moduleDirectories: ['node_modules', 'src'],
  
  // Extensions de fichiers
  moduleFileExtensions: ['js', 'json'],
  
  // Transformations
  transform: {},
  
  // Variables d'environnement
  testEnvironmentOptions: {
    NODE_ENV: 'test'
  }
}; 