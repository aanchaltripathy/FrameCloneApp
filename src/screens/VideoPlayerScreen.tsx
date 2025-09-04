import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, GestureResponderEvent, FlatList, TouchableOpacity, PanResponder } from 'react-native';
import { Text, Button, Card, TextInput, IconButton, Avatar, Divider, Chip } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import Svg, { Path } from 'react-native-svg';
import { Video, AVPlaybackStatus, ResizeMode } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';

const localVideoSource = require('../../assets/videos/sample-video.mp4');
const FALLBACK_VIDEO_URI = 'https://d23dyxeqlo5psv.cloudfront.net/big_buck_bunny.mp4';
// Bump this key string when you replace the sample video to force a remount once
const VIDEO_REMOUNT_KEY = 'sample-video-v2';
const STORAGE_KEY = '@framecloneapp_comments';
const DRAWINGS_KEY = '@framecloneapp_drawings';

type CommentItem = { id: string; text: string; time: number; author: string; createdAt: string };

type Point = { x: number; y: number };
type Stroke = { color: string; points: Point[] };

type DrawingsBySecond = Record<string, Stroke[]>; // key is integer seconds as string

const formatTime = (seconds: number) => {
  if (!isFinite(seconds)) return '00:00';
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0');
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, '0');
  return `${m}:${s}`;
};

const formatRelative = (iso: string) => {
  const diffMs = Date.now() - new Date(iso).getTime();
  const s = Math.max(1, Math.floor(diffMs / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
};

const buildPathD = (points: Array<{ x: number; y: number }>) => {
  if (points.length === 0) return '';
  const [first, ...rest] = points;
  return `M ${first.x} ${first.y} ` + rest.map((p) => `L ${p.x} ${p.y}`).join(' ');
};

const AVAILABLE_COLORS = ['#ff5252', '#4caf50', '#2962ff', '#ffb300'];

const VideoPlayerScreen: React.FC = () => {
  const navigation = useNavigation();
  const playerRef = useRef<Video | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [useFallback, setUseFallback] = useState(false);

  // Comments state
  const [commentInput, setCommentInput] = useState('');
  const [comments, setComments] = useState<CommentItem[]>([]);
  const listRef = useRef<FlatList<CommentItem> | null>(null);

  // Drawing overlay state
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentColor, setCurrentColor] = useState(AVAILABLE_COLORS[0]);
  const [strokes, setStrokes] = useState<Stroke[]>([]); // working strokes when drawing
  const [drawingsBySecond, setDrawingsBySecond] = useState<DrawingsBySecond>({});
  const currentSecondKey = useMemo(() => String(Math.floor(position)), [position]);
  const savedStrokesForCurrentSecond = drawingsBySecond[currentSecondKey] || [];

  // Recreate PanResponder whenever drawing mode or color changes so it captures the latest state
  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => isDrawing,
    onMoveShouldSetPanResponder: () => isDrawing,
    onPanResponderGrant: (e) => {
      if (!isDrawing) return;
      const { locationX, locationY } = e.nativeEvent;
      const newStroke: Stroke = { color: currentColor, points: [{ x: locationX, y: locationY }] };
      setStrokes((s) => [...s, newStroke]);
    },
    onPanResponderMove: (e) => {
      if (!isDrawing) return;
      const { locationX, locationY } = e.nativeEvent;
      setStrokes((s) => {
        if (s.length === 0) return s;
        const copy = s.slice();
        const last = { ...copy[copy.length - 1] };
        last.points = [...last.points, { x: locationX, y: locationY }];
        copy[copy.length - 1] = last;
        return copy;
      });
    },
    onPanResponderRelease: () => {},
    onPanResponderTerminate: () => {},
  }), [isDrawing, currentColor]);

  const enableDrawing = async () => {
    setIsDrawing(true);
    const video = playerRef.current;
    try { await video?.pauseAsync(); } catch {}
    setStrokes([]);
  };

  const toggleDrawing = async () => {
    if (isDrawing) {
      setIsDrawing(false);
      setStrokes([]);
      return;
    }
    await enableDrawing();
  };

  const saveDrawingForCurrentTime = async () => {
    const key = currentSecondKey;
    const updated: DrawingsBySecond = { ...drawingsBySecond, [key]: strokes };
    setDrawingsBySecond(updated);
    await saveDrawings(updated);
    setIsDrawing(false);
  };

  const [pausedForComment, setPausedForComment] = useState(false);
  const [pausedAtSec, setPausedAtSec] = useState<number | null>(null);

  const pauseForCommentAtCurrentSecond = async () => {
    const video = playerRef.current;
    if (!video) return;
    try {
      const exact = Math.max(0, Math.floor(position));
      await video.pauseAsync();
      await video.setPositionAsync(exact * 1000);
      setPausedForComment(true);
      setPausedAtSec(exact);
      setCommentInput((prev) => prev && prev.trim().length > 0 ? prev : `[${formatTime(exact)}] `);
    } catch {}
  };

  useEffect(() => {
    const load = async () => {
      try {
        // Gather comments from known key plus any legacy keys containing 'comment'
        const keys = await AsyncStorage.getAllKeys();
        const candidateKeys = Array.from(new Set([STORAGE_KEY, ...keys.filter((k) => /comment/i.test(k))]));
        const batches = await AsyncStorage.multiGet(candidateKeys);
        const collected: CommentItem[] = [];
        for (const [, value] of batches) {
          if (!value) continue;
          try {
            const raw = JSON.parse(value) as any;
            let arr: any[] = [];
            if (Array.isArray(raw)) {
              arr = raw;
            } else if (Array.isArray(raw?.comments)) {
              arr = raw.comments;
            } else if (raw && typeof raw === 'object') {
              // Handle maps keyed by id
              arr = Object.values(raw);
            }
            for (let i = 0; i < arr.length; i++) {
              const c = arr[i];
              collected.push({
                id: String(c?.id ?? `migrated-${i}-${Date.now()}`),
                text: String(c?.text ?? ''),
                time: Number.isFinite(c?.time) ? c.time : 0,
                author: String(c?.author ?? 'User'),
                createdAt: typeof c?.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
              });
            }
          } catch {}
        }
        // de-duplicate by id+text+time
        const uniqMap = new Map<string, CommentItem>();
        for (const c of collected) {
          const key = `${c.id}|${c.text}|${c.time}`;
          if (!uniqMap.has(key)) uniqMap.set(key, c);
        }
        const normalized = Array.from(uniqMap.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        setComments(normalized);
        try { await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(normalized)); } catch {}
        console.log('[CommentsLoader] candidateKeys:', candidateKeys);
        console.log('[CommentsLoader] loaded comments:', normalized.length);
      } catch {}
      try {
        const drawingsJson = await AsyncStorage.getItem(DRAWINGS_KEY);
        if (drawingsJson) {
          const saved: DrawingsBySecond = JSON.parse(drawingsJson);
          setDrawingsBySecond(saved);
        }
      } catch {}
    };
    load();
  }, []);

  const saveComments = async (list: CommentItem[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {}
  };

  const saveDrawings = async (map: DrawingsBySecond) => {
    try {
      await AsyncStorage.setItem(DRAWINGS_KEY, JSON.stringify(map));
    } catch {}
  };

  const onStatusUpdate = (status: AVPlaybackStatus) => {
    if (!status.isLoaded) return;
    const durationSec = (status.durationMillis ?? 0) / 1000;
    const positionSec = (status.positionMillis ?? 0) / 1000;
    setDuration(durationSec);
    setPosition(positionSec);
    setIsPlaying(status.isPlaying ?? false);
    setIsMuted(status.isMuted ?? false);
    if ('error' in status && status.error) {
      setVideoError(status.error);
    }
  };

  const togglePlayPause = async () => {
    const video = playerRef.current; 
    if (!video) return;
    try {
      if (isPlaying) {
        await video.pauseAsync();
      } else {
        await video.playAsync();
      }
    } catch (e) { setVideoError('Playback error'); }
  };

  const seekBy = async (deltaSeconds: number) => {
    const video = playerRef.current; 
    if (!video) return;
    try {
      const nextMs = Math.max(0, Math.min(duration, position + deltaSeconds)) * 1000;
      await video.setPositionAsync(nextMs);
    } catch {}
  };

  const seekTo = async (timeSeconds: number) => {
    const video = playerRef.current; 
    if (!video) return;
    try {
      await video.setPositionAsync(Math.max(0, Math.min(duration, timeSeconds)) * 1000);
    } catch {}
  };

  const toggleMute = async () => {
    const video = playerRef.current; 
    if (!video) return;
    try {
      await video.setIsMutedAsync(!isMuted);
    } catch {}
  };

  const submitComment = async () => {
    const raw = commentInput.trim();
    if (!raw) return;

    // If user keeps the leading [mm:ss] tag in the input, strip it from saved text
    const tagMatch = raw.match(/^\[(\d{2}:\d{2})\]\s*(.*)$/);
    const cleanedText = tagMatch ? tagMatch[2] : raw;

    const newComment: CommentItem = {
      id: Date.now().toString(),
      text: cleanedText,
      time: Math.floor((pausedAtSec ?? position)),
      author: 'You',
      createdAt: new Date().toISOString(),
    };
    const updated = [newComment, ...comments];
    setComments(updated);
    // bring the new item into view immediately
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    setCommentInput('');
    await saveComments(updated);

    if (pausedForComment && playerRef.current) {
      try {
        await playerRef.current.playAsync();
      } catch {}
    }
    setPausedForComment(false);
    setPausedAtSec(null);
  };

  const renderStrokePaths = (paths: Stroke[]) => (
    <Svg style={StyleSheet.absoluteFill}>
      {paths.map((s, idx) => (
        <Path key={idx} d={buildPathD(s.points)} stroke={s.color} strokeWidth={3} fill="none" />
      ))}
    </Svg>
  );

  const CommentsHeaderTabs = () => (
    <View style={styles.tabsRow}>
      <View style={[styles.tabItem, styles.tabItemActive]}>
        <Text style={styles.tabTextActive}>Comments</Text>
      </View>
      <View style={[styles.tabItem]}>
        <Text style={styles.tabText}>Fields</Text>
      </View>
    </View>
  );

  const FilterBar = () => (
    <View style={styles.filterRow}>
      <Chip mode="outlined" compact style={styles.filterChip} textStyle={styles.filterChipText}>All comments</Chip>
      <View style={{ flex: 1 }} />
      <IconButton icon="magnify" iconColor="#cbd5e1" size={18} onPress={() => {}} />
      <IconButton icon="sort" iconColor="#cbd5e1" size={18} onPress={() => {}} />
      <IconButton icon="dots-horizontal" iconColor="#cbd5e1" size={18} onPress={() => {}} />
    </View>
  );

  const renderComment = ({ item }: { item: CommentItem }) => (
    <View style={styles.commentItem}>
      <View style={styles.commentHeader}>
        <Avatar.Text size={28} label={item.author.slice(0, 1)} style={{ backgroundColor: '#2e3453' }} />
        <View style={{ marginLeft: 8, flex: 1 }}>
          <Text style={styles.author}>{item.author}</Text>
          <Text style={styles.metaSmall}>{formatRelative(item.createdAt)}</Text>
        </View>
        <IconButton icon="pound" size={16} iconColor="#9aa0b6" onPress={() => {}} />
        <IconButton icon="dots-horizontal" size={16} iconColor="#9aa0b6" onPress={() => {}} />
      </View>
      <View style={styles.commentBodyRow}>
        <Chip compact style={styles.inlineTimeChip} textStyle={{ color: '#ffffff', fontWeight: '700', fontSize: 12, lineHeight: 12 }} onPress={() => seekTo(item.time)}>
          {formatTime(item.time)}
        </Chip>
        <Text style={styles.commentText}>{item.text}</Text>
      </View>
      <View style={styles.replyRow}>
        <TouchableOpacity>
          <Text style={styles.replyText}>Reply</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Nothing 14 Launch</Text>
      <Card style={styles.videoCard}>
        <Card.Content>
          <View style={styles.playerWrap}>
            <Video
              key={VIDEO_REMOUNT_KEY}
              ref={(ref) => (playerRef.current = ref)}
              source={useFallback ? { uri: FALLBACK_VIDEO_URI } : localVideoSource}
              style={styles.video}
              resizeMode={ResizeMode.CONTAIN}
              shouldPlay={false}
              isMuted={isMuted}
              isLooping
              useNativeControls
              onPlaybackStatusUpdate={onStatusUpdate}
              onError={(e) => {
                setVideoError('Failed to load local video. Using fallback sample.');
                setUseFallback(true);
              }}
              usePoster
              posterSource={useFallback ? undefined : localVideoSource}
            />
            {savedStrokesForCurrentSecond.length > 0 && (
              <View pointerEvents="none" style={styles.drawingOverlay}>
                {renderStrokePaths(savedStrokesForCurrentSecond)}
              </View>
            )}
            {isDrawing && (
              <View
                style={styles.drawingOverlay}
                pointerEvents="auto"
                {...panResponder.panHandlers}
              >
                {renderStrokePaths(strokes)}
              </View>
            )}
          </View>

          {videoError ? (
            <Text style={styles.errorText}>{videoError}</Text>
          ) : null}

          <View style={styles.controlsRow}>
            <IconButton iconColor="#e6e8ef" icon={isPlaying ? 'pause' : 'play'} onPress={togglePlayPause} />
            <IconButton iconColor="#e6e8ef" icon="rewind-10" onPress={() => seekBy(-10)} />
            <IconButton iconColor="#e6e8ef" icon="fast-forward-10" onPress={() => seekBy(10)} />
            <IconButton iconColor="#e6e8ef" icon={isMuted ? 'volume-off' : 'volume-high'} onPress={toggleMute} />
            <View style={{ flex: 1 }} />
            <IconButton
              iconColor="#e6e8ef"
              icon={isDrawing ? 'pencil-off' : 'pencil'}
              accessibilityLabel="Toggle drawing overlay"
              onPress={toggleDrawing}
            />
          </View>

          <Text style={styles.time}>{`${formatTime(position)} / ${formatTime(duration)}`}</Text>

          {isDrawing && (
            <View style={styles.actionRow}>
              <View style={styles.colorRow}>
                {AVAILABLE_COLORS.map((c) => (
                  <TouchableOpacity key={c} onPress={() => setCurrentColor(c)} style={[styles.colorSwatch, { backgroundColor: c, borderColor: currentColor === c ? '#fff' : 'transparent' }]} />
                ))}
              </View>
              <Button onPress={saveDrawingForCurrentTime} mode="contained">Save</Button>
            </View>
          )}
        </Card.Content>
      </Card>

      <Card style={styles.commentsCard}>
        <CommentsHeaderTabs />
        <Divider style={{ backgroundColor: '#2a3150' }} />
        <FilterBar />
        <Divider style={{ backgroundColor: '#2a3150' }} />
        <Card.Content style={styles.commentsListArea}>
          <Text style={styles.commentsCounter}>All comments ({comments.length})</Text>
          <FlatList
            ref={(r) => (listRef.current = r)}
            data={comments}
            keyExtractor={(item) => item.id}
            renderItem={renderComment}
            ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
            ListEmptyComponent={<Text style={{ color: '#cbd5e1', textAlign: 'center', marginTop: 12 }}>No comments yet.</Text>}
            contentContainerStyle={{ paddingVertical: 10 }}
            keyboardShouldPersistTaps="handled"
          />
        </Card.Content>
        <Divider style={{ backgroundColor: '#2a3150' }} />
        <View 
          style={styles.addRowBottom}
          onTouchStart={pauseForCommentAtCurrentSecond}
        >
          <View style={styles.toolsRow}>
            <Chip style={styles.timeChip} textStyle={{ color: '#ffffff', fontWeight: '700', fontSize: 12, lineHeight: 12 }} compact>{formatTime(position)}</Chip>
            <IconButton
              icon={isDrawing ? 'pencil-off' : 'pencil'}
              iconColor="#e6e8ef"
              onPress={toggleDrawing}
              accessibilityLabel="Toggle drawing"
              style={{ margin: 0 }}
            />
            <View style={[styles.colorPreview, { backgroundColor: currentColor }]} />
          </View>
          <TextInput
            mode="outlined"
            placeholder="Leave your comment..."
            placeholderTextColor="#cbd5e1"
            value={commentInput}
            onChangeText={setCommentInput}
            style={styles.input}
            textColor="#ffffff"
            outlineColor="#2a3150"
            activeOutlineColor="#3b82f6"
            returnKeyType="send"
            onSubmitEditing={submitComment}
            onFocus={pauseForCommentAtCurrentSecond}
          />
          <Button 
            mode="contained" 
            onPress={submitComment} 
            style={styles.sendButton}
            contentStyle={{ paddingHorizontal: 16, paddingVertical: 6 }}
            labelStyle={{ color: '#ffffff', fontWeight: '700' }}
          >
            Send
          </Button>
        </View>
      </Card>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 12,
    backgroundColor: '#0b1020',
    gap: 12,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
    color: '#e6e8ef',
  },
  videoCard: {
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#121832',
  },
  playerWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
    position: 'relative',
  },
  video: {
    width: '100%',
    height: 210,
    backgroundColor: '#000',
  },
  drawingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingTop: 6,
  },
  time: {
    marginTop: 6,
    fontWeight: '600',
    color: '#e6e8ef',
    textAlign: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginRight: 8,
  },
  colorSwatch: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 2,
  },
  errorText: {
    color: '#ff7b7b',
    marginTop: 6,
  },
  commentsCard: {
    flex: 1,
    backgroundColor: '#141b37',
    borderRadius: 12,
    overflow: 'hidden',
  },
  addRowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 8,
    backgroundColor: '#141b37',
  },
  toolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeChip: {
    backgroundColor: 'rgba(245,226,123,0.25)',
    borderColor: '#f5e27b',
    borderWidth: 2,
    height: 26,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  colorPreview: {
    width: 16,
    height: 16,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#2a3150',
  },
  input: {
    flex: 1,
    backgroundColor: '#1b2344',
    color: '#ffffff',
  },
  sendButton: {
    marginLeft: 6,
  },
  commentItem: {
    backgroundColor: '#1b2140',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#2a3150',
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  author: {
    fontWeight: '600',
    color: '#ffffff',
  },
  metaSmall: {
    color: '#cbd5e1',
    fontSize: 12,
  },
  commentText: {
    marginTop: 6,
    lineHeight: 20,
    color: '#f3f4f6',
  },
  replyRow: {
    marginTop: 6,
  },
  replyText: {
    color: '#d1d5db',
    fontWeight: '500',
  },
  commentTime: {
    color: '#f5e27b',
    fontWeight: '700',
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingTop: 10,
    gap: 8,
  },
  tabItem: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#0f1530',
  },
  tabItemActive: {
    backgroundColor: '#20263d',
  },
  tabText: {
    color: '#e5e7eb',
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  filterChip: {
    backgroundColor: '#0f1530',
    borderColor: '#2a3150',
  },
  filterChipText: {
    color: '#e5e7eb',
  },
  commentBodyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 8,
  },
  inlineTimeChip: {
    backgroundColor: 'rgba(245,226,123,0.25)',
    borderColor: '#f5e27b',
    borderWidth: 2,
    height: 26,
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  commentsListArea: {
    flex: 1,
    minHeight: 200,
  },
  commentsCounter: {
    color: '#e5e7eb',
    fontWeight: '600',
    marginBottom: 6,
  },
});

export default VideoPlayerScreen;
