module.exports = {
  env: {
    node: true,
    es2021: true,
    jest: true
  },
  extends: [
    'eslint:recommended'
  ],
  parserOptions: {
    ecmaVersion: 12,
    sourceType: 'module'
  },
  rules: {
    // Règles de base
    'indent': ['error', 2],
    'linebreak-style': ['error', 'unix'],
    'quotes': ['error', 'single'],
    'semi': ['error', 'always'],
    
    // Variables
    'no-unused-vars': ['error', { 'argsIgnorePattern': '^_' }],
    'no-undef': 'error',
    
    // Fonctions
    'no-empty-function': 'warn',
    'prefer-arrow-callback': 'error',
    
    // Objets et tableaux
    'object-curly-spacing': ['error', 'always'],
    'array-bracket-spacing': ['error', 'never'],
    
    // Chaînes
    'template-curly-spacing': ['error', 'never'],
    
    // Console (permis en développement)
    'no-console': process.env.NODE_ENV === 'production' ? 'warn' : 'off',
    
    // Autres
    'no-trailing-spaces': 'error',
    'eol-last': 'error',
    'comma-dangle': ['error', 'never'],
    'no-multiple-empty-lines': ['error', { 'max': 2 }]
  },
  globals: {
    // Variables globales de Node.js
    'process': 'readonly',
    'Buffer': 'readonly',
    '__dirname': 'readonly',
    '__filename': 'readonly',
    
    // Variables globales d'Express
    'express': 'readonly',
    'app': 'readonly',
    'req': 'readonly',
    'res': 'readonly',
    'next': 'readonly'
  }
}; 