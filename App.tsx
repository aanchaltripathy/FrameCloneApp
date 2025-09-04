import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { Provider as PaperProvider } from 'react-native-paper';
import { StatusBar } from 'expo-status-bar';

import VideoPlayerScreen from './src/screens/VideoPlayerScreen';
import CommentsScreen from './src/screens/CommentsScreen';

export type RootStackParamList = {
  VideoPlayer: undefined;
  Comments: { comments: Array<{ id: string; text: string; time: number }> } | undefined;
};

const Stack = createStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <PaperProvider>
      <NavigationContainer>
        <Stack.Navigator initialRouteName="VideoPlayer">
          <Stack.Screen 
            name="VideoPlayer" 
            component={VideoPlayerScreen}
            options={{ title: 'FrameCloneApp' }}
          />
          <Stack.Screen 
            name="Comments" 
            component={CommentsScreen}
            options={{ title: 'Comments' }}
          />
        </Stack.Navigator>
        <StatusBar style="auto" />
      </NavigationContainer>
    </PaperProvider>
  );
}
