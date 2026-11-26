import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  ScrollView,
  Dimensions,
  Platform,
  Animated,
  PanResponder,
  Easing,
} from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useNotesStore } from './notes.store';
import { useNavigationStore } from '../navigation/navigation.store';
import { NoteItem, NotesCategory } from './notes.types';
import { colors, radii, spacing, typography } from '../../shared/theme/tokens';
import { useToast } from '../../shared/components/Toast';
import { audioRecorder } from './utils/audioRecorder';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DISC_SIZE = Math.min(310, SCREEN_WIDTH - 50);

const NOTE_TABS: { id: NotesCategory; label: string }[] = [
  { id: 'all', label: 'All Spaces' },
  { id: 'Work', label: 'Work' },
  { id: 'Prayan', label: 'Prayan' },
  { id: 'Health', label: 'Health' },
  { id: 'Travel', label: 'Travel' },
];

/**
 * Dynamic Multi-Speaker Palette
 * Supports unlimited participants (Speaker 1, 2, 3, 4, 5... or named roles)
 */
const SPEAKER_THEMES = [
  { bg: '#f8fafc', border: '#2563eb', dot: '#2563eb', label: '#1d4ed8' }, // Speaker 1 (Blue / Cobalt)
  { bg: '#f0fdf4', border: '#16a34a', dot: '#16a34a', label: '#15803d' }, // Speaker 2 (Emerald / Green)
  { bg: '#faf5ff', border: '#9333ea', dot: '#9333ea', label: '#7e22ce' }, // Speaker 3 (Purple / Violet)
  { bg: '#fffbeb', border: '#d97706', dot: '#d97706', label: '#b45309' }, // Speaker 4 (Amber / Gold)
  { bg: '#fff1f2', border: '#e11d48', dot: '#e11d48', label: '#be123c' }, // Speaker 5 (Rose / Coral)
  { bg: '#f0fdfa', border: '#0d9488', dot: '#0d9488', label: '#0f766e' }, // Speaker 6 (Teal / Cyan)
  { bg: '#eef2ff', border: '#4f46e5', dot: '#4f46e5', label: '#4338ca' }, // Speaker 7 (Indigo)
  { bg: '#fefce8', border: '#ca8a04', dot: '#ca8a04', label: '#a16207' }, // Speaker 8 (Warm Ochre)
];

const getSpeakerTheme = (name: string, fallbackIdx: number) => {
  const numMatch = name.match(/\b(?:speaker|person)\s*(\d+)/i);
  if (numMatch) {
    const idx = (parseInt(numMatch[1], 10) - 1) % SPEAKER_THEMES.length;
    return SPEAKER_THEMES[Math.max(0, idx)];
  }
  if (name.toLowerCase().includes('you') || name.toLowerCase().includes('self')) {
    return SPEAKER_THEMES[0];
  }
  // Deterministic color hash for named speakers (e.g. Rahul, Sneha, Client)
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
    hash |= 0;
  }
  const themeIdx = Math.abs(hash) % SPEAKER_THEMES.length;
  return SPEAKER_THEMES[themeIdx];
};

/**
 * Photorealistic Chronograph / Tape-Reel Bezel Ticks
 * Renders 60 graduation ticks with 12 o'clock needle marker
 */
const BezelTicks: React.FC<{ size: number }> = React.memo(({ size }) => {
  const center = size / 2;
  const outerR = center - 8;

  const ticks = useMemo(() => {
    const list = [];
    for (let i = 0; i < 60; i++) {
      const isMajor = i % 5 === 0;
      const len = isMajor ? 9 : 4.5;
      const rad = (i * 6 * Math.PI) / 180;
      const x1 = center + (outerR - len) * Math.sin(rad);
      const y1 = center - (outerR - len) * Math.cos(rad);
      const x2 = center + outerR * Math.sin(rad);
      const y2 = center - outerR * Math.cos(rad);

      list.push(
        <Line
          key={i}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={isMajor ? '#0f172a' : '#cbd5e1'}
          strokeWidth={isMajor ? 1.5 : 1}
          strokeLinecap="round"
        />
      );
    }
    return list;
  }, [size, center, outerR]);

  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      {/* Outer Dial Track Circle */}
      <Circle
        cx={center}
        cy={center}
        r={outerR}
        stroke="#e2e8f0"
        strokeWidth={1}
        fill="none"
      />
      {ticks}
      {/* 12 O'Clock Master Needle / Marker */}
      <Line
        x1={center}
        y1={center - outerR - 2}
        x2={center}
        y2={center - outerR + 13}
        stroke="#0f172a"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
    </Svg>
  );
});

/**
 * 🎡 Circular Progress Track (Clockwise Colored Sweep while Recording)
 * Runs right along the inner perimeter of the chronograph ticks.
 * Glides smoothly 360° clockwise from 12 o'clock in radiant fiery coral/orange,
 * with a glowing leading bead that indicates live progression.
 */
interface CircularProgressTrackProps {
  size: number;
  isRecording: boolean;
  progressAnim: Animated.Value;
  liveVolume: number;
}

const CircularProgressTrack: React.FC<CircularProgressTrackProps> = React.memo(({
  size,
  isRecording,
  progressAnim,
  liveVolume,
}) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!isRecording) {
      setProgress(0);
      return;
    }
    const listenerId = progressAnim.addListener(({ value }) => {
      setProgress(value);
    });
    return () => {
      progressAnim.removeListener(listenerId);
    };
  }, [isRecording, progressAnim]);

  if (!isRecording && progress === 0) {
    return null;
  }

  const center = size / 2;
  const radius = center - 19;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  // Position of glowing head indicator at the leading tip
  const angleRad = (progress * 360 - 90) * (Math.PI / 180);
  const dotX = center + radius * Math.cos(angleRad);
  const dotY = center + radius * Math.sin(angleRad);

  const isSpeaking = liveVolume > 15;
  const trackColor = isSpeaking ? '#ef4444' : '#f97316';
  const trackGlowColor = isSpeaking ? 'rgba(239, 68, 68, 0.35)' : 'rgba(249, 115, 22, 0.35)';

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size}>
        {/* Subtle background guide ring */}
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke="rgba(226, 232, 240, 0.6)"
          strokeWidth={3.5}
          fill="none"
        />

        {/* Ambient soft glow under the progressive track */}
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={trackGlowColor}
          strokeWidth={7}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="none"
          transform={`rotate(-90 ${center} ${center})`}
        />

        {/* Crisp Radiant Colored Track moving clockwise */}
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={trackColor}
          strokeWidth={3.5}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="none"
          transform={`rotate(-90 ${center} ${center})`}
        />

        {/* Glowing Head Bead / Chronograph Needle Point */}
        {progress > 0.003 && (
          <>
            <Circle
              cx={dotX}
              cy={dotY}
              r={6}
              fill={trackGlowColor}
            />
            <Circle
              cx={dotX}
              cy={dotY}
              r={3.5}
              fill="#ffffff"
              stroke={trackColor}
              strokeWidth={1.8}
            />
          </>
        )}
      </Svg>
    </View>
  );
});

export const NotesScreen: React.FC = () => {
  const {
    currentCategory,
    setCategory,
    notes,
    selectedNote,
    selectNote,
    addNote,
    deleteNote,
    recordVoiceMeeting,
    syncTasksToCalendar,
    fetchNotes,
    isLoading,
  } = useNotesStore();
  const { navigate } = useNavigationStore();
  const { showToast } = useToast();

  // Active Disc in Rotary Stack
  const [activeIndex, setActiveIndex] = useState(0);

  // 🎡 3D Roller-Coaster Orbit Loop & Recording Animation Values
  const orbitProgress = useRef(new Animated.Value(0)).current; // -1 to 0 to 1
  const gestureTiltY = useRef(new Animated.Value(0)).current;
  const bezelRotDeg = useRef(0);
  const bezelRotAnim = useRef(new Animated.Value(0)).current;
  const glintAnim = useRef(new Animated.Value(0)).current; // Specular light sheen
  const recordingTrackAnim = useRef(new Animated.Value(0)).current; // 🎡 60-second clockwise progress track sweep
  const isAnimatingRef = useRef(false);

  // 🃏 Cascading Domino Stagger Animation Values for Note Details Sheet
  const staggerAnim1 = useRef(new Animated.Value(0)).current; // Executive Summary
  const staggerAnim2 = useRef(new Animated.Value(0)).current; // Key Decisions
  const staggerAnim3 = useRef(new Animated.Value(0)).current; // Action Items
  const staggerAnim4 = useRef(new Animated.Value(0)).current; // Spoken Dialogue / Transcript

  // 1. Vertical Roller-Coaster Orbit Trajectory (Lifts up close, then curves deep to back)
  const heroTranslateY = Animated.add(
    orbitProgress.interpolate({
      inputRange: [-1, -0.4, 0, 0.4, 1],
      outputRange: [75, -55, 0, -65, 80],
    }),
    gestureTiltY.interpolate({
      inputRange: [-120, 0, 120],
      outputRange: [-35, 0, 35],
      extrapolate: 'clamp',
    })
  );

  // 2. 3D Depth Scale (Lifts near camera with 1.07x scale, shrinks to 0.74x when diving to back of deck)
  const heroScale = Animated.add(
    orbitProgress.interpolate({
      inputRange: [-1, -0.4, 0, 0.4, 1],
      outputRange: [0.74, 1.07, 1.00, 1.07, 0.74],
    }),
    gestureTiltY.interpolate({
      inputRange: [-120, 0, 120],
      outputRange: [-0.03, 0, -0.03],
      extrapolate: 'clamp',
    })
  );

  // 3. 3D Cylindrical Tilt (Pitching over the crest of the orbit)
  const heroTiltDeg = Animated.add(
    orbitProgress.interpolate({
      inputRange: [-1, -0.4, 0, 0.4, 1],
      outputRange: [55, -22, 0, -38, 60],
    }),
    gestureTiltY.interpolate({
      inputRange: [-120, 0, 120],
      outputRange: [-28, 0, 28],
      extrapolate: 'clamp',
    })
  );

  const heroRotateX = heroTiltDeg.interpolate({
    inputRange: [-180, 0, 180],
    outputRange: ['-180deg', '0deg', '180deg'],
  });

  const heroRotateZ = orbitProgress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-14deg', '0deg', '14deg'],
  });

  // 4. Atmospheric Depth Fade
  const heroOpacity = orbitProgress.interpolate({
    inputRange: [-1, -0.7, 0, 0.7, 1],
    outputRange: [0.25, 0.85, 1.00, 0.85, 0.25],
  });

  // 5. Specular Glint Sheen Interpolation
  const glintOpacity = glintAnim.interpolate({
    inputRange: [0, 0.4, 0.8, 1],
    outputRange: [0, 0.85, 0.4, 0],
  });
  const glintTranslateX = glintAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-DISC_SIZE * 0.7, DISC_SIZE * 0.9],
  });

  // 6. Chronograph Bezel Mechanical Rotation
  const bezelRotation = bezelRotAnim.interpolate({
    inputRange: [-360, 0, 360],
    outputRange: ['-360deg', '0deg', '360deg'],
  });

  // 7. Stacked Disc 2 (Ascending from peeking position to hero position along the lower orbit)
  const disc2Scale = orbitProgress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.82, 0.88, 1.02],
  });
  const disc2TranslateY = orbitProgress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [18, 0, -42],
  });
  const disc2Opacity = orbitProgress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.65, 0.82, 1.00],
  });

  // 8. Stacked Disc 3 (Ascending from furthest position along the orbit)
  const disc3Scale = orbitProgress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.70, 0.76, 0.86],
  });
  const disc3TranslateY = orbitProgress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [14, 0, -28],
  });
  const disc3Opacity = orbitProgress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.35, 0.50, 0.75],
  });

  // Playback Simulation
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSeconds, setPlaybackSeconds] = useState(0);
  const playTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [liveVolume, setLiveVolume] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [meetingArea, setMeetingArea] = useState<NoteItem['area']>('Work');
  const recordTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteArea, setNoteArea] = useState<NoteItem['area']>('Work');

  useEffect(() => {
    fetchNotes();
    if ('prewarm' in audioRecorder) {
      (audioRecorder as any).prewarm().catch(() => {});
    }
  }, []);

  // Filtered Notes by selected Space
  const filteredNotes = useMemo(() => {
    if (currentCategory === 'all') return notes;
    return notes.filter((n) => n.area === currentCategory);
  }, [notes, currentCategory]);

  // Reset active index to 0 when category changes
  useEffect(() => {
    setActiveIndex(0);
    setIsPlaying(false);
    setPlaybackSeconds(0);
  }, [currentCategory]);

  // Ensure active index stays within bounds
  useEffect(() => {
    if (activeIndex >= filteredNotes.length) {
      setActiveIndex(Math.max(0, filteredNotes.length - 1));
    }
    // Reset playback when switching active disc
    setIsPlaying(false);
    setPlaybackSeconds(0);
    if (playTimerRef.current) clearInterval(playTimerRef.current);
  }, [filteredNotes.length, activeIndex]);

  const currentDisc = filteredNotes[activeIndex] || filteredNotes[0];
  const nextDisc1 = filteredNotes[(activeIndex + 1) % filteredNotes.length];
  const nextDisc2 = filteredNotes[(activeIndex + 2) % filteredNotes.length];

  // Playback Timer
  useEffect(() => {
    if (isPlaying) {
      const maxSec = currentDisc?.duration_seconds || 150;
      playTimerRef.current = setInterval(() => {
        setPlaybackSeconds((prev) => {
          if (prev >= maxSec) {
            setIsPlaying(false);
            return 0;
          }
          return prev + 1;
        });
      }, 1000);
    } else {
      if (playTimerRef.current) clearInterval(playTimerRef.current);
    }
    return () => {
      if (playTimerRef.current) clearInterval(playTimerRef.current);
    };
  }, [isPlaying, currentDisc]);

  // 🎡 Continuous Circular Progress Track Clockwise Sweep while Recording (60s per 360° lap)
  useEffect(() => {
    if (isRecording) {
      recordingTrackAnim.setValue(0);
      const loopAnim = Animated.loop(
        Animated.timing(recordingTrackAnim, {
          toValue: 1,
          duration: 60000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      );
      loopAnim.start();
      return () => {
        loopAnim.stop();
        recordingTrackAnim.setValue(0);
      };
    } else {
      recordingTrackAnim.stopAnimation();
      recordingTrackAnim.setValue(0);
    }
  }, [isRecording]);

  // 🃏 Cascading Domino Stagger Animation Trigger when opening Note Details
  useEffect(() => {
    if (selectedNote) {
      staggerAnim1.setValue(0);
      staggerAnim2.setValue(0);
      staggerAnim3.setValue(0);
      staggerAnim4.setValue(0);

      Animated.stagger(65, [
        Animated.spring(staggerAnim1, {
          toValue: 1,
          friction: 6.5,
          tension: 80,
          useNativeDriver: true,
        }),
        Animated.spring(staggerAnim2, {
          toValue: 1,
          friction: 6.5,
          tension: 80,
          useNativeDriver: true,
        }),
        Animated.spring(staggerAnim3, {
          toValue: 1,
          friction: 6.5,
          tension: 80,
          useNativeDriver: true,
        }),
        Animated.spring(staggerAnim4, {
          toValue: 1,
          friction: 6.5,
          tension: 80,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      staggerAnim1.setValue(0);
      staggerAnim2.setValue(0);
      staggerAnim3.setValue(0);
      staggerAnim4.setValue(0);
    }
  }, [selectedNote?.id]);

  const togglePlay = () => {
    setIsPlaying((prev) => !prev);
  };

  const handleSkip = (seconds: number) => {
    const maxSec = currentDisc?.duration_seconds || 150;
    setPlaybackSeconds((prev) => Math.max(0, Math.min(maxSec, prev + seconds)));
  };

  const handleRotateNext = () => {
    if (isAnimatingRef.current || filteredNotes.length <= 1) return;
    isAnimatingRef.current = true;

    // 1. Mechanically rotate the outer chronograph bezel ticks clockwise
    bezelRotDeg.current += 36;
    Animated.timing(bezelRotAnim, {
      toValue: bezelRotDeg.current,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    // 2. Roller-Coaster 3D Orbit: Lift up close, pitch over crest, dive back into depth
    Animated.timing(orbitProgress, {
      toValue: 1,
      duration: 175,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      // 3. Switch memo at orbit apex
      setActiveIndex((prev) => (prev + 1) % filteredNotes.length);

      // 4. Position incoming disc from lower orbit curve
      orbitProgress.setValue(-0.85);

      // 5. Authentic tactile spring bounce settling into hero position
      Animated.spring(orbitProgress, {
        toValue: 0,
        friction: 5.2,
        tension: 75,
        useNativeDriver: true,
      }).start(() => {
        isAnimatingRef.current = false;
        // 6. Trigger specular light glint sheen across newly landed disc
        glintAnim.setValue(0);
        Animated.timing(glintAnim, {
          toValue: 1,
          duration: 480,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }).start();
      });
    });
  };

  const handleRotatePrev = () => {
    if (isAnimatingRef.current || filteredNotes.length <= 1) return;
    isAnimatingRef.current = true;

    // 1. Mechanically rotate the outer chronograph bezel ticks counter-clockwise
    bezelRotDeg.current -= 36;
    Animated.timing(bezelRotAnim, {
      toValue: bezelRotDeg.current,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    // 2. Reverse Roller-Coaster 3D Orbit
    Animated.timing(orbitProgress, {
      toValue: -1,
      duration: 175,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setActiveIndex((prev) => (prev - 1 + filteredNotes.length) % filteredNotes.length);
      orbitProgress.setValue(0.85);

      Animated.spring(orbitProgress, {
        toValue: 0,
        friction: 5.2,
        tension: 75,
        useNativeDriver: true,
      }).start(() => {
        isAnimatingRef.current = false;
        // Specular glint sheen
        glintAnim.setValue(0);
        Animated.timing(glintAnim, {
          toValue: 1,
          duration: 480,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }).start();
      });
    });
  };

  // Touch Swipe Gesture with Magnetic Elastic Resistance
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 10,
        onPanResponderMove: (_, gestureState) => {
          if (!isAnimatingRef.current) {
            gestureTiltY.setValue(gestureState.dy * 0.5);
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          Animated.spring(gestureTiltY, {
            toValue: 0,
            friction: 5.5,
            tension: 75,
            useNativeDriver: true,
          }).start();

          if (gestureState.dy < -32 || gestureState.vy < -0.4) {
            handleRotateNext();
          } else if (gestureState.dy > 32 || gestureState.vy > 0.4) {
            handleRotatePrev();
          }
        },
      }),
    [filteredNotes.length]
  );

  // Recording Logic
  const handleToggleRecord = async () => {
    if (isRecording) {
      // Stop and analyze
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if ('onLiveTranscript' in audioRecorder) {
        (audioRecorder as any).onLiveTranscript = undefined;
      }
      if ('onVolumeChange' in audioRecorder) {
        (audioRecorder as any).onVolumeChange = undefined;
      }
      setIsRecording(false);
      setIsAnalyzing(true);

      const secondsRecorded = recordSeconds || 8;

      try {
        const { audioBase64, rawTranscript, mimeType } = await audioRecorder.stop();
        const effectiveTranscript = (rawTranscript || liveTranscript || '').trim();
        const targetArea = (currentCategory !== 'all' ? currentCategory : meetingArea) as NoteItem['area'];
        const generatedNote = await recordVoiceMeeting(
          effectiveTranscript.length > 3
            ? effectiveTranscript
            : `Voice Memo · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          targetArea,
          secondsRecorded,
          audioBase64,
          mimeType,
          effectiveTranscript
        );

        setIsAnalyzing(false);
        setRecordSeconds(0);
        setLiveTranscript('');
        setLiveVolume(0);
        setActiveIndex(0); // Make new note the top active disc!

        if (generatedNote?.id) {
          try {
            await syncTasksToCalendar(generatedNote.id);
            showToast('✓ Memo saved & synced to Calendar!', 'success');
          } catch {
            showToast('✓ Voice memo recorded & processed!', 'success');
          }
        }
      } catch (err) {
        setIsAnalyzing(false);
        setLiveTranscript('');
        showToast('Error saving recording', 'error');
      }
    } else {
      // Start recording
      setIsRecording(true);
      setRecordSeconds(0);
      setLiveTranscript('');

      if ('onLiveTranscript' in audioRecorder) {
        (audioRecorder as any).onLiveTranscript = (txt: string) => {
          setLiveTranscript(txt);
        };
      }

      if ('onVolumeChange' in audioRecorder) {
        (audioRecorder as any).onVolumeChange = (vol: number) => {
          setLiveVolume(vol);
        };
      }

      await audioRecorder.start();

      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    }
  };

  // 🎙️ All-in-One Master Controller
  // Tap: Play / Pause (or Stop recording & create AI MoM if recording)
  const handleMasterPress = () => {
    if (isRecording) {
      handleToggleRecord();
    } else {
      togglePlay();
    }
  };

  // Hold 0.45s: Start Voice Recording with Instant AI MoM Processing
  const handleMasterLongPress = () => {
    if (!isRecording) {
      if (isPlaying) {
        setIsPlaying(false);
      }
      handleToggleRecord();
      showToast('🎙️ Recording started! Speak now...', 'info');
    }
  };

  const handleSaveTextNote = async () => {
    if (!noteTitle.trim()) {
      showToast('Please enter a memo title', 'warning');
      return;
    }
    await addNote(noteTitle.trim(), noteBody.trim(), noteArea);
    setNoteTitle('');
    setNoteBody('');
    setIsAddOpen(false);
    setActiveIndex(0);
    showToast('✓ Note saved to archive', 'success');
  };

  const handleDeleteActive = async (id: string) => {
    await deleteNote(id);
    selectNote(null);
    showToast('Note deleted', 'info');
  };

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <View style={styles.container}>
      {/* 1. TOP EDITORIAL HEADER */}
      <View style={styles.topHeader}>
        <View style={styles.titleColumn}>
          <Text style={styles.headerVoice}>NOTES</Text>
        </View>

        {/* Top Right Action Controls */}
        <View style={styles.topActionsCol}>
          {/* Quick Capture Text Note */}
          <TouchableOpacity
            style={styles.quickCaptureBtn}
            onPress={() => setIsAddOpen(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.quickCaptureBtnText}>+ Capture</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Recording Status Live Banner (if recording) */}
      {isRecording && (
        <View style={styles.liveRecordBanner}>
          <View style={[styles.redPulseDot, { opacity: liveVolume > 10 ? 1 : 0.6 }]} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
              <Text style={styles.liveRecordText}>
                RECORDING · {formatTimer(recordSeconds)}
              </Text>
              {/* Hardware Mic Input Level Visualizer */}
              <View style={styles.volumeMeterRow}>
                <View style={[styles.volDot, liveVolume > 5 && styles.volDotActive]} />
                <View style={[styles.volDot, liveVolume > 20 && styles.volDotActive]} />
                <View style={[styles.volDot, liveVolume > 40 && styles.volDotActive]} />
                <View style={[styles.volDot, liveVolume > 65 && styles.volDotActive]} />
              </View>
            </View>
            {liveTranscript ? (
              <Text style={styles.liveSpeechText} numberOfLines={2}>
                "{liveTranscript}"
              </Text>
            ) : (
              <Text style={styles.liveSpeechSub}>Listening... (Far-field AGC active: speak at normal speed)</Text>
            )}
          </View>
        </View>
      )}

      {/* 2. ROTARY DISC WHEEL STACK (The Luxury Hero Centerpiece) */}
      <View style={styles.carouselContainer}>
        {/* Navigation Step Indicators / Arrows */}
        <View style={styles.navControlsRow}>
          <TouchableOpacity
            style={styles.rotaryStepBtn}
            onPress={handleRotatePrev}
            activeOpacity={0.6}
            accessibilityLabel="Previous memo"
          >
            <Text style={styles.rotaryStepArrow}>▲</Text>
          </TouchableOpacity>

          <View style={styles.memoIndexCounter}>
            <Text style={styles.memoIndexText}>
              {filteredNotes.length > 0 ? `${activeIndex + 1} / ${filteredNotes.length}` : '0 / 0'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.rotaryStepBtn}
            onPress={handleRotateNext}
            activeOpacity={0.6}
            accessibilityLabel="Next memo"
          >
            <Text style={styles.rotaryStepArrow}>▼</Text>
          </TouchableOpacity>
        </View>

        {/* Rotary Disc Stack View */}
        <View style={styles.discViewport}>
          {filteredNotes.length === 0 ? (
            <View style={styles.emptyDiscBox}>
              <Text style={{ fontSize: 32 }}>🎙️</Text>
              <Text style={styles.emptyDiscTitle}>
                {currentCategory === 'all' ? 'No voice memos' : `No ${currentCategory} memos`}
              </Text>
              <Text style={styles.emptyDiscSub}>
                {currentCategory === 'all'
                  ? 'Hold center button (0.5s) to record a memo'
                  : `Hold center button (0.5s) to record in ${currentCategory}`}
              </Text>
              <TouchableOpacity
                style={[
                  styles.playMasterBtn,
                  { marginTop: 14 },
                  isRecording && styles.playMasterBtnRecording,
                ]}
                onPress={handleMasterPress}
                onLongPress={handleMasterLongPress}
                delayLongPress={450}
                activeOpacity={0.8}
              >
                {isRecording ? (
                  <View style={styles.recordingStopBox} />
                ) : (
                  <Text style={styles.playMasterIcon}>🎙️</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {/* DISC 3 (Furthest Stacked Disc Peeking Below with Orbit Arc) */}
              {filteredNotes.length > 2 && (
                <Animated.View
                  style={[
                    styles.discCard,
                    styles.discThird,
                    {
                      transform: [
                        { perspective: 1200 },
                        { scale: disc3Scale },
                        { translateY: disc3TranslateY },
                      ],
                      opacity: disc3Opacity,
                    },
                  ]}
                >
                  <TouchableOpacity
                    style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}
                    activeOpacity={0.8}
                    onPress={() => setActiveIndex((activeIndex + 2) % filteredNotes.length)}
                  >
                    <BezelTicks size={DISC_SIZE * 0.76} />
                    <Text style={styles.subDiscTitle} numberOfLines={1}>
                      {nextDisc2?.title || 'Meeting Details'}
                    </Text>
                  </TouchableOpacity>
                </Animated.View>
              )}

              {/* DISC 2 (Second Stacked Disc Peeking Below with Orbit Arc) */}
              {filteredNotes.length > 1 && (
                <Animated.View
                  style={[
                    styles.discCard,
                    styles.discSecond,
                    {
                      transform: [
                        { perspective: 1200 },
                        { scale: disc2Scale },
                        { translateY: disc2TranslateY },
                      ],
                      opacity: disc2Opacity,
                    },
                  ]}
                >
                  <TouchableOpacity
                    style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}
                    activeOpacity={0.8}
                    onPress={handleRotateNext}
                  >
                    <BezelTicks size={DISC_SIZE * 0.88} />
                    <Text style={styles.subDiscTitle} numberOfLines={1}>
                      {nextDisc1?.title || 'Invoice Reviews'}
                    </Text>
                  </TouchableOpacity>
                </Animated.View>
              )}

              {/* ACTIVE HERO DISC (Center, Front with 3D Roller-Coaster Orbit Loop) */}
              <Animated.View
                {...panResponder.panHandlers}
                style={[
                  styles.discCard,
                  styles.discActive,
                  {
                    transform: [
                      { perspective: 1200 },
                      { translateY: heroTranslateY },
                      { scale: heroScale },
                      { rotateX: heroRotateX },
                      { rotateZ: heroRotateZ },
                    ],
                    opacity: heroOpacity,
                    borderColor: '#f1f5f9',
                    borderWidth: 1,
                    shadowColor: isRecording ? '#f97316' : '#000',
                    shadowOpacity: isRecording ? 0.16 : 0.08,
                    shadowRadius: isRecording ? 20 : 20,
                  },
                ]}
              >
                {/* Photorealistic Chronograph Bezel Ticks */}
                <Animated.View
                  style={{
                    position: 'absolute',
                    width: DISC_SIZE,
                    height: DISC_SIZE,
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: [{ rotate: bezelRotation }],
                  }}
                >
                  <BezelTicks size={DISC_SIZE} />
                </Animated.View>

                {/* 🎡 Circular Progress Track (Clockwise Colored Sweep while Recording) */}
                <CircularProgressTrack
                  size={DISC_SIZE}
                  isRecording={isRecording}
                  progressAnim={recordingTrackAnim}
                  liveVolume={liveVolume}
                />

                {/* Specular Light Sheen / Glint across the Disc */}
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    width: 55,
                    height: DISC_SIZE * 1.5,
                    top: -DISC_SIZE * 0.25,
                    backgroundColor: 'rgba(255, 255, 255, 0.7)',
                    opacity: glintOpacity,
                    transform: [
                      { translateX: glintTranslateX },
                      { rotate: '25deg' },
                    ],
                    borderRadius: 28,
                  }}
                />

                {/* Inner Interactive Disc Content */}
                <View style={styles.activeDiscContent}>
                  {/* Space / Area Badge */}
                  <View style={styles.discAreaBadge}>
                    <Text style={styles.discAreaText}>
                      {currentDisc?.area || 'WORK'}
                    </Text>
                  </View>

                  {/* Memo Title (Tappable to open MoM & Transcript) */}
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => selectNote(currentDisc)}
                    style={{ alignItems: 'center' }}
                  >
                    <Text style={styles.activeDiscTitle} numberOfLines={2}>
                      {currentDisc?.title || 'Terms Discussion'}
                    </Text>
                  </TouchableOpacity>

                  {/* Playback Controls Row: ( 10 )  ▶  ( 10 ) */}
                  <View style={styles.playbackControlsRow}>
                    {/* Skip -10s */}
                    <TouchableOpacity
                      style={styles.skipBtn}
                      onPress={() => handleSkip(-10)}
                      activeOpacity={0.7}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Text style={styles.skipBtnText}>10</Text>
                    </TouchableOpacity>

                    {/* All-in-One Master Controller Button (Play, Pause, Hold to Record, Tap to Stop) */}
                    <TouchableOpacity
                      style={[
                        styles.playMasterBtn,
                        isRecording && styles.playMasterBtnRecording,
                        isRecording && {
                          borderColor: liveVolume > 15 ? '#ef4444' : '#f97316',
                          shadowColor: liveVolume > 15 ? '#ef4444' : '#f97316',
                        },
                      ]}
                      onPress={handleMasterPress}
                      onLongPress={handleMasterLongPress}
                      delayLongPress={450}
                      activeOpacity={0.8}
                      accessibilityLabel={isRecording ? 'Stop recording' : isPlaying ? 'Pause memo' : 'Play memo'}
                    >
                      {isRecording ? (
                        <View style={styles.recordingStopBox} />
                      ) : (
                        <Text style={styles.playMasterIcon}>
                          {isPlaying ? '❚❚' : '▶'}
                        </Text>
                      )}
                    </TouchableOpacity>

                    {/* Skip +10s */}
                    <TouchableOpacity
                      style={styles.skipBtn}
                      onPress={() => handleSkip(10)}
                      activeOpacity={0.7}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Text style={styles.skipBtnText}>10</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Playback / Recording Timer */}
                  <Text style={[styles.discTimerText, isRecording && styles.discTimerRecording]}>
                    {isRecording ? `REC · ${formatTimer(recordSeconds)}` : formatTimer(playbackSeconds)}
                  </Text>

                  {/* Details / MoM / Transcript '...' Button */}
                  <TouchableOpacity
                    style={styles.discMoreBtn}
                    onPress={() => selectNote(currentDisc)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
                  >
                    <Text style={styles.discMoreDots}>•••</Text>
                  </TouchableOpacity>
                </View>
              </Animated.View>
            </>
          )}
        </View>
      </View>

      {/* 3. HORIZONTAL SPACES PILLS (Under Dial - Thumb Reach) */}
      <View style={styles.spacesBarContainer}>
        {isRecording ? (
          <View style={styles.recordingPillActiveRow}>
            <View style={[styles.redPulseDot, { width: 8, height: 8, borderRadius: 4, marginRight: 8 }]} />
            <Text style={styles.recordingPillActiveText}>
              Recording in progress · Tap center to finish & create MoM
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.spacesScrollContent}
          >
            {NOTE_TABS.map((tab) => {
              const isSelected = currentCategory === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[
                    styles.spacePill,
                    isSelected && styles.spacePillActive,
                  ]}
                  onPress={() => {
                    setCategory(tab.id);
                    setActiveIndex(0);
                  }}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter by ${tab.label}`}
                >
                  <Text
                    style={[
                      styles.spacePillText,
                      isSelected && styles.spacePillTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      {/* 4. MODAL: NOTE DETAILS, AI MOM & TRANSCRIPT SHEET */}
      <Modal visible={!!selectedNote} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.detailsModalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <View style={styles.modalAreaBadge}>
                    <Text style={styles.modalAreaBadgeText}>{selectedNote?.area || 'WORK'}</Text>
                  </View>
                  <Text style={styles.modalDateText}>
                    {selectedNote?.date} · {selectedNote?.source || 'Voice Memo'}
                  </Text>
                </View>
                <Text style={styles.modalSheetTitle}>
                  {(selectedNote?.title || '').replace(/^🎙️?\s*/, '')}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {/* Subtle Trash Icon Button */}
                <TouchableOpacity
                  onPress={() => {
                    if (selectedNote?.id) handleDeleteActive(selectedNote.id);
                  }}
                  style={styles.deleteMiniBtn}
                  accessibilityLabel="Delete voice memo"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.deleteMiniIcon}>🗑️</Text>
                </TouchableOpacity>
                {/* Close Button */}
                <TouchableOpacity
                  onPress={() => selectNote(null)}
                  style={styles.closeRoundBtn}
                  accessibilityLabel="Close sheet"
                >
                  <Text style={styles.closeRoundBtnText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1, marginTop: 8 }}>
              {/* Note Content / Overview (shown ONLY if mom_data.summary is not present, avoiding duplicate text) */}
              {!selectedNote?.mom_data?.summary && selectedNote?.body ? (
                <Text style={styles.modalOverviewText}>{selectedNote.body}</Text>
              ) : null}

              {/* Card 1: AI MoM Executive Summary (Domino Stagger 1) */}
              {selectedNote?.mom_data?.summary && (
                <Animated.View
                  style={[
                    styles.momBlockSummary,
                    {
                      opacity: staggerAnim1,
                      transform: [
                        {
                          translateY: staggerAnim1.interpolate({
                            inputRange: [0, 1],
                            outputRange: [28, 0],
                          }),
                        },
                        {
                          scale: staggerAnim1.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.96, 1],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <Text style={styles.momBlockKicker}>📌 EXECUTIVE SUMMARY</Text>
                  <Text style={styles.momBlockText}>{selectedNote.mom_data.summary}</Text>
                </Animated.View>
              )}

              {/* Card 2: Key Decisions (Domino Stagger 2) */}
              {selectedNote?.mom_data?.decisions && selectedNote.mom_data.decisions.length > 0 && (
                <Animated.View
                  style={[
                    styles.momBlockDecisions,
                    {
                      opacity: staggerAnim2,
                      transform: [
                        {
                          translateY: staggerAnim2.interpolate({
                            inputRange: [0, 1],
                            outputRange: [28, 0],
                          }),
                        },
                        {
                          scale: staggerAnim2.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.96, 1],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <Text style={styles.momBlockKickerGreen}>🤝 KEY DECISIONS TAKEN</Text>
                  {selectedNote.mom_data.decisions.map((dec, i) => (
                    <Text key={i} style={styles.decisionItemText}>
                      • {dec}
                    </Text>
                  ))}
                </Animated.View>
              )}

              {/* Card 3: Action Items with Calendar Sync (Domino Stagger 3) */}
              {selectedNote?.mom_data?.actions && selectedNote.mom_data.actions.length > 0 && (
                <Animated.View
                  style={[
                    styles.momBlockActions,
                    {
                      opacity: staggerAnim3,
                      transform: [
                        {
                          translateY: staggerAnim3.interpolate({
                            inputRange: [0, 1],
                            outputRange: [28, 0],
                          }),
                        },
                        {
                          scale: staggerAnim3.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.96, 1],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <View style={styles.actionHeaderBar}>
                    <Text style={styles.momBlockKickerWarm}>✅ ACTION ITEMS (MOM)</Text>
                    <TouchableOpacity
                      style={styles.syncCalendarPill}
                      onPress={async () => {
                        if (selectedNote?.id) {
                          await syncTasksToCalendar(selectedNote.id);
                          showToast('✓ Synced to Calendar timeline!', 'success');
                        }
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.syncCalendarPillText}>✓ Sync</Text>
                    </TouchableOpacity>
                  </View>

                  {selectedNote.mom_data.actions.map((act, i) => (
                    <View key={i} style={styles.actionItemBox}>
                      <Text style={styles.actionTaskLabel}>• {act.task}</Text>
                      <View style={styles.actionMetaBadge}>
                        <Text style={styles.actionMetaText}>
                          {act.assignee} · {act.due}
                        </Text>
                      </View>
                    </View>
                  ))}
                </Animated.View>
              )}

              {/* Card 4: Spoken Dialogue / Transcript with Multi-Speaker Diarization (Domino Stagger 4) */}
              {selectedNote?.transcript && (
                <Animated.View
                  style={[
                    styles.transcriptBlock,
                    {
                      opacity: staggerAnim4,
                      transform: [
                        {
                          translateY: staggerAnim4.interpolate({
                            inputRange: [0, 1],
                            outputRange: [28, 0],
                          }),
                        },
                        {
                          scale: staggerAnim4.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.96, 1],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  {(() => {
                    const lines = selectedNote.transcript
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean);

                    const speakerRegex = /^(Speaker \d+|[A-Za-z0-9_]+(?:\s*\([^)]+\))?):\s*(.*)$/i;

                    const distinctSpeakers = new Set<string>();
                    lines.forEach((line, idx) => {
                      const match = line.match(speakerRegex);
                      const spk = match ? match[1] : (idx % 2 === 0 ? 'Speaker 1 (You)' : 'Speaker 2');
                      distinctSpeakers.add(spk);
                    });
                    const speakerCount = distinctSpeakers.size;

                    return (
                      <>
                        <View style={styles.transcriptHeaderRow}>
                          <Text style={styles.transcriptKicker}>🎙️ MULTI-SPEAKER DIALOGUE</Text>
                          <View style={styles.diarizationBadge}>
                            <Text style={styles.diarizationBadgeText}>
                              {speakerCount > 1 ? `${speakerCount} Voices Active` : 'Multi-Voice Active'}
                            </Text>
                          </View>
                        </View>

                        {lines.map((line, idx) => {
                          const match = line.match(speakerRegex);
                          const speakerName = match ? match[1] : (idx % 2 === 0 ? 'Speaker 1 (You)' : `Speaker ${(idx % 4) + 1}`);
                          const speechText = match ? match[2] : line;
                          const theme = getSpeakerTheme(speakerName, idx);

                          return (
                            <View
                              key={idx}
                              style={[
                                styles.speakerBubble,
                                {
                                  backgroundColor: theme.bg,
                                  borderLeftColor: theme.border,
                                  borderWidth: 1,
                                  borderColor: theme.border + '25',
                                },
                              ]}
                            >
                              <View style={styles.speakerBadgeRow}>
                                <View style={[styles.speakerDot, { backgroundColor: theme.dot }]} />
                                <Text style={[styles.speakerNameLabel, { color: theme.label }]}>
                                  {speakerName}
                                </Text>
                              </View>
                              <Text style={styles.speakerSpeechText}>{speechText}</Text>
                            </View>
                          );
                        })}
                      </>
                    );
                  })()}
                </Animated.View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 5. MODAL: QUICK TEXT CAPTURE */}
      <Modal visible={isAddOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.captureModalCard}>
            <Text style={styles.modalSheetTitle}>Capture New Memo</Text>
            <Text style={styles.inputLabel}>Title</Text>
            <TextInput
              style={styles.cleanInput}
              placeholder="e.g. Conversation with counsel..."
              value={noteTitle}
              onChangeText={setNoteTitle}
              placeholderTextColor="#94a3b8"
            />

            <Text style={styles.inputLabel}>Notes / Details</Text>
            <TextInput
              style={[styles.cleanInput, styles.cleanTextArea]}
              placeholder="Decisions, strategic points..."
              value={noteBody}
              onChangeText={setNoteBody}
              multiline
              numberOfLines={4}
              placeholderTextColor="#94a3b8"
            />

            <Text style={styles.inputLabel}>Space Category</Text>
            <View style={styles.categoryPickerRow}>
              {(['Work', 'Prayan', 'Health', 'Travel'] as const).map((area) => (
                <TouchableOpacity
                  key={area}
                  style={[
                    styles.catPickerPill,
                    noteArea === area && styles.catPickerPillActive,
                  ]}
                  onPress={() => setNoteArea(area)}
                >
                  <Text
                    style={[
                      styles.catPickerText,
                      noteArea === area && styles.catPickerTextActive,
                    ]}
                  >
                    {area}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.captureModalActions}>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                onPress={() => setIsAddOpen(false)}
              >
                <Text style={styles.cancelModalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveModalBtn}
                onPress={handleSaveTextNote}
              >
                <Text style={styles.saveModalBtnText}>Save to Stack</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>



      {/* 7. AI PROCESSING OVERLAY */}
      {isAnalyzing && (
        <View style={styles.analyzingOverlay}>
          <View style={styles.analyzingCard}>
            <ActivityIndicator size="large" color="#0f172a" />
            <Text style={styles.analyzingTitle}>AI Processing Voice Memo</Text>
            <Text style={styles.analyzingSubtitle}>
              Synthesizing conversation, extracting decisions, and generating Minutes of Meeting...
            </Text>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },

  // 1. TOP EDITORIAL HEADER
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 24,
    paddingTop: Platform.OS === 'ios' ? 54 : 32,
    paddingBottom: 8,
  },
  titleColumn: {
    gap: -6,
  },
  headerVoice: {
    fontSize: 40,
    fontWeight: '900',
    fontFamily: typography.fontFamily.uiMedium,
    color: '#000000',
    letterSpacing: -1.5,
    lineHeight: 40,
  },
  headerMemos: {
    fontSize: 40,
    fontWeight: '900',
    fontFamily: typography.fontFamily.uiMedium,
    color: '#000000',
    letterSpacing: -1.5,
    lineHeight: 40,
  },
  topActionsCol: {
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  calendarPillBtn: {
    backgroundColor: '#fff7ed',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ffedd5',
  },
  calendarPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#c2410c',
    fontFamily: typography.fontFamily.uiMedium,
  },
  filterPillBtn: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    fontFamily: typography.fontFamily.uiMedium,
  },
  quickCaptureBtn: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  quickCaptureBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#ffffff',
  },

  liveRecordBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fef2f2',
    paddingVertical: 6,
    marginHorizontal: 24,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fecaca',
    marginTop: 4,
  },
  redPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
  },
  liveRecordText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#dc2626',
    letterSpacing: 0.5,
  },
  liveSpeechText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#991b1b',
    marginTop: 2,
    fontStyle: 'italic',
  },
  liveSpeechSub: {
    fontSize: 10,
    color: '#f87171',
    marginTop: 1,
  },
  volumeMeterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  volDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#cbd5e1',
  },
  volDotActive: {
    backgroundColor: '#22c55e',
    height: 8,
  },

  // 2. ROTARY DISC VIEWPORT & CAROUSEL
  carouselContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginTop: -10,
  },
  navControlsRow: {
    position: 'absolute',
    top: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    zIndex: 20,
  },
  rotaryStepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rotaryStepArrow: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '800',
  },
  memoIndexCounter: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
  },
  memoIndexText: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    fontWeight: '700',
    color: '#475569',
  },

  discViewport: {
    width: DISC_SIZE,
    height: DISC_SIZE + 100,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  emptyDiscBox: {
    width: DISC_SIZE,
    height: DISC_SIZE,
    borderRadius: DISC_SIZE / 2,
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
    gap: 8,
  },
  emptyDiscTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  emptyDiscSub: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
  },

  discCard: {
    position: 'absolute',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 8,
  },

  // Third Disc in Stack
  discThird: {
    width: DISC_SIZE * 0.76,
    height: DISC_SIZE * 0.76,
    borderRadius: (DISC_SIZE * 0.76) / 2,
    top: '46%',
    zIndex: 1,
    opacity: 0.5,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },

  // Second Disc in Stack
  discSecond: {
    width: DISC_SIZE * 0.88,
    height: DISC_SIZE * 0.88,
    borderRadius: (DISC_SIZE * 0.88) / 2,
    top: '36%',
    zIndex: 2,
    opacity: 0.82,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  subDiscTitle: {
    position: 'absolute',
    bottom: 24,
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
    paddingHorizontal: 20,
  },

  // Active Disc (Top Front)
  discActive: {
    width: DISC_SIZE,
    height: DISC_SIZE,
    borderRadius: DISC_SIZE / 2,
    top: '12%',
    zIndex: 10,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    overflow: 'hidden',
  },
  activeDiscContent: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  discAreaBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginBottom: 6,
  },
  discAreaText: {
    fontSize: 9,
    fontFamily: typography.fontFamily.uiMedium,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 1,
  },
  activeDiscTitle: {
    fontSize: 18,
    fontWeight: '800',
    fontFamily: typography.fontFamily.uiMedium,
    color: '#000000',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 16,
  },

  // Controls Row: ( 10 )  ▶  ( 10 )
  playbackControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
    marginBottom: 12,
  },
  skipBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  skipBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0f172a',
  },
  playMasterBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  playMasterBtnRecording: {
    backgroundColor: '#18181b',
    borderWidth: 2.5,
    borderColor: '#ef4444',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 14,
    elevation: 8,
  },
  recordingStopBox: {
    width: 18,
    height: 18,
    backgroundColor: '#ef4444',
    borderRadius: 3,
  },
  playMasterIcon: {
    fontSize: 18,
    color: '#ffffff',
    marginLeft: 2,
  },

  recordingGlowHalo: {
    position: 'absolute',
    width: DISC_SIZE - 4,
    height: DISC_SIZE - 4,
    borderRadius: (DISC_SIZE - 4) / 2,
    borderWidth: 2,
  },

  discTimerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  discTimerRecording: {
    color: '#ef4444',
    fontWeight: '800',
  },
  discMoreBtn: {
    paddingVertical: 2,
    paddingHorizontal: 12,
  },
  discMoreDots: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: 2,
  },

  // 3. HORIZONTAL SPACES SELECTOR BAR (Under Dial)
  spacesBarContainer: {
    width: '100%',
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Platform.OS === 'ios' ? 24 : 12,
  },
  spacesScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    gap: 8,
  },
  spacePill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  spacePillActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 3,
  },
  spacePillText: {
    fontSize: 12.5,
    fontFamily: typography.fontFamily.uiMedium,
    fontWeight: '600',
    color: '#64748b',
    letterSpacing: 0.2,
  },
  spacePillTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  recordingPillActiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  recordingPillActiveText: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
    fontWeight: '700',
    color: '#ef4444',
  },

  // 4. DETAILS / MOM MODAL STYLES
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  detailsModalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    height: '85%',
    maxHeight: '90%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 14,
  },
  modalAreaBadge: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  modalAreaBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1e293b',
  },
  modalDateText: {
    fontSize: 11,
    color: '#64748b',
  },
  modalSheetTitle: {
    fontSize: 19,
    fontWeight: '800',
    fontFamily: typography.fontFamily.uiMedium,
    color: '#0f172a',
  },
  deleteMiniBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteMiniIcon: {
    fontSize: 14,
  },
  closeRoundBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeRoundBtnText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '800',
  },
  modalOverviewText: {
    fontSize: 13.5,
    color: '#334155',
    lineHeight: 20,
    marginBottom: 16,
  },
  momBlockSummary: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
    gap: 6,
  },
  momBlockKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0284c7',
    letterSpacing: 0.5,
  },
  momBlockText: {
    fontSize: 13,
    color: '#1e293b',
    lineHeight: 19,
  },
  momBlockDecisions: {
    backgroundColor: '#f0fdf4',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    marginBottom: 14,
    gap: 6,
  },
  momBlockKickerGreen: {
    fontSize: 10,
    fontWeight: '800',
    color: '#16a34a',
    letterSpacing: 0.5,
  },
  decisionItemText: {
    fontSize: 12.5,
    color: '#14532d',
    lineHeight: 18,
  },
  momBlockActions: {
    backgroundColor: '#fffbeb',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#fef08a',
    marginBottom: 14,
    gap: 8,
  },
  actionHeaderBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  momBlockKickerWarm: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
    letterSpacing: 0.5,
  },
  syncCalendarPill: {
    backgroundColor: '#d97706',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  syncCalendarPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ffffff',
  },
  actionItemBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fef3c7',
  },
  actionTaskLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78350f',
    flex: 1,
  },
  actionMetaBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  actionMetaText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#92400e',
  },
  transcriptBlock: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
    gap: 8,
  },
  transcriptHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  transcriptKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.5,
  },
  diarizationBadge: {
    backgroundColor: '#ede9fe',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ddd6fe',
  },
  diarizationBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#6d28d9',
  },
  speakerBubble: {
    borderRadius: 10,
    padding: 10,
    borderLeftWidth: 3,
    marginBottom: 6,
    gap: 4,
  },
  speakerBubble1: {
    backgroundColor: '#f8fafc',
    borderLeftColor: '#2563eb',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  speakerBubble2: {
    backgroundColor: '#f0fdf4',
    borderLeftColor: '#16a34a',
    borderWidth: 1,
    borderColor: '#dcfce7',
  },
  speakerBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  speakerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  speakerDot1: {
    backgroundColor: '#2563eb',
  },
  speakerDot2: {
    backgroundColor: '#16a34a',
  },
  speakerNameLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  speakerLabel1: {
    color: '#1d4ed8',
  },
  speakerLabel2: {
    color: '#15803d',
  },
  speakerSpeechText: {
    fontSize: 12,
    color: '#1e293b',
    lineHeight: 18,
  },
  transcriptBodyText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 18,
    fontStyle: 'italic',
  },
  deleteNoteBtn: {
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
    marginTop: 8,
    marginBottom: 24,
  },
  deleteNoteBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#dc2626',
  },

  // 5. QUICK CAPTURE MODAL
  captureModalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    gap: 10,
  },
  inputLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    marginTop: 6,
  },
  cleanInput: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  cleanTextArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  categoryPickerRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  catPickerPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  catPickerPillActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  catPickerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  catPickerTextActive: {
    color: '#ffffff',
  },
  captureModalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  cancelModalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  cancelModalBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
  },
  saveModalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#0f172a',
    alignItems: 'center',
  },
  saveModalBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },

  // 6. FILTER MENU MODAL
  filterMenuCard: {
    backgroundColor: '#ffffff',
    marginHorizontal: 40,
    marginBottom: 'auto',
    marginTop: 'auto',
    borderRadius: 20,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
    gap: 4,
  },
  filterMenuTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 6,
  },
  filterMenuItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  filterMenuItemActive: {
    backgroundColor: '#f8fafc',
  },
  filterMenuItemText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  filterMenuItemTextActive: {
    color: '#0f172a',
    fontWeight: '800',
  },
  filterMenuCheck: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },

  // 7. AI ANALYZING OVERLAY
  analyzingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  analyzingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: 280,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 6,
  },
  analyzingTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  analyzingSubtitle: {
    fontSize: 11.5,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 16,
  },
});
