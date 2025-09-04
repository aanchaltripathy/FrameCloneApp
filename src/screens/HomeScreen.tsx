import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Button, Card } from 'react-native-paper';

const HomeScreen: React.FC = () => {
  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <Card.Content>
          <Text variant="headlineMedium">Welcome to FrameCloneApp</Text>
          <Text variant="bodyMedium" style={styles.subtitle}>
            A React Native app for video frame analysis and manipulation
          </Text>
        </Card.Content>
      </Card>
      
      <View style={styles.buttonContainer}>
        <Button 
          mode="contained" 
          onPress={() => console.log('Video Player pressed')}
          style={styles.button}
        >
          Open Video Player
        </Button>
        
        <Button 
          mode="outlined" 
          onPress={() => console.log('Settings pressed')}
          style={styles.button}
        >
          Settings
        </Button>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#f5f5f5',
  },
  card: {
    marginBottom: 20,
  },
  subtitle: {
    marginTop: 10,
    color: '#666',
  },
  buttonContainer: {
    gap: 15,
  },
  button: {
    marginVertical: 5,
  },
});

export default HomeScreen;
