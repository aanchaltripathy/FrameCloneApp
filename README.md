# FrameCloneApp

A React Native application built with Expo for video frame analysis and manipulation.

## Project Structure

```
FrameCloneApp/
├── src/
│   ├── screens/          # Screen components
│   ├── components/       # Reusable UI components
│   ├── context/          # React Context providers
│   ├── hooks/            # Custom React hooks
│   └── storage/          # Local storage utilities
├── assets/
│   ├── videos/           # Video assets
│   └── icons/            # Icon assets
└── App.tsx               # Main application component
```

## Dependencies

### Core Dependencies
- **React Navigation**: `@react-navigation/native` + `@react-navigation/stack`
- **Video Player**: `react-native-video`
- **Local Storage**: `@react-native-async-storage/async-storage`
- **SVG Support**: `react-native-svg`
- **Gesture Handling**: `react-native-gesture-handler`
- **Animations**: `react-native-reanimated`
- **UI Components**: `react-native-paper`

### Additional Dependencies
- `react-native-screens`
- `react-native-safe-area-context`

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Start the development server**:
   ```bash
   npm start
   ```

3. **Run on specific platform**:
   ```bash
   # iOS
   npm run ios
   
   # Android
   npm run android
   
   # Web
   npm run web
   ```

## Features

- Video playback and frame analysis
- Drawing overlays on video frames
- Local storage for user preferences
- Modern UI with React Native Paper
- Gesture-based interactions
- Navigation between screens

## Development

This project uses:
- **TypeScript** for type safety
- **Expo** for cross-platform development
- **React Navigation** for screen navigation
- **React Native Paper** for Material Design components

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

This project is licensed under the MIT License.
