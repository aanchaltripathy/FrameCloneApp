import React from 'react';
import { View, StyleSheet, FlatList } from 'react-native';
import { Text, List } from 'react-native-paper';
import { RouteProp, useRoute } from '@react-navigation/native';

export type Comment = { id: string; text: string; time: number };

type RouteParams = {
  params?: {
    comments?: Comment[];
  };
};

const formatTime = (seconds: number) => {
  if (!isFinite(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, '0');
  return `${m}:${s}`;
};

const CommentsScreen: React.FC = () => {
  const route = useRoute<RouteProp<RouteParams, 'params'>>();
  const comments = route.params?.comments ?? [];

  return (
    <View style={styles.container}>
      {comments.length === 0 ? (
        <Text>No comments yet.</Text>
      ) : (
        <FlatList
          data={comments}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <List.Item
              title={item.text}
              description={`Time: ${formatTime(item.time)}`}
              left={(props) => <List.Icon {...props} icon="comment" />}
            />
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 12,
    backgroundColor: '#fff',
  },
});

export default CommentsScreen;
