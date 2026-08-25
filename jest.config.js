module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|@react-native-documents|@react-native-async-storage|@sayem314|react-native-.*|@dr\\.pogodin/react-native-fs)/)',
  ],
};
