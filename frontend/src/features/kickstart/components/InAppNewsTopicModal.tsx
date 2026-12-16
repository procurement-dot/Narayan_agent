import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useKickstartStore } from '../kickstart.store';

interface InAppNewsTopicModalProps {
  visible: boolean;
  onClose: () => void;
}

const POPULAR_TOPICS = [
  'World',
  'Pune',
  'Sports',
  'India',
  'Tech & AI',
  'Finance & Markets',
  'Science',
  'Startups',
  'Infrastructure',
  'Clean Energy',
  'Automotive',
  'Health & Longevity',
];

export const InAppNewsTopicModal: React.FC<InAppNewsTopicModalProps> = ({
  visible,
  onClose,
}) => {
  const { selectedTopics, curateNewsByTopics, isCuratingNews } = useKickstartStore();

  const [topics, setTopics] = useState<string[]>(selectedTopics || ['World', 'Pune', 'Sports']);
  const [customInput, setCustomInput] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('');

  // Sync with store when opening
  React.useEffect(() => {
    if (visible) {
      setTopics(selectedTopics.length > 0 ? selectedTopics : ['World', 'Pune', 'Sports']);
      setStatusMsg('');
    }
  }, [visible, selectedTopics]);

  if (!visible) return null;

  const handleAddCustomTopic = () => {
    const trimmed = customInput.trim();
    if (!trimmed) return;
    if (!topics.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setTopics([...topics, trimmed]);
    }
    setCustomInput('');
  };

  const handleTogglePopular = (topicName: string) => {
    if (topics.some((t) => t.toLowerCase() === topicName.toLowerCase())) {
      setTopics(topics.filter((t) => t.toLowerCase() !== topicName.toLowerCase()));
    } else {
      setTopics([...topics, topicName]);
    }
  };

  const handleRemoveTopic = (topicName: string) => {
    setTopics(topics.filter((t) => t !== topicName));
  };

  const handleApplyCurate = async () => {
    if (topics.length === 0) {
      setStatusMsg('Please add at least one topic (e.g. World, Pune, Sports).');
      return;
    }
    await curateNewsByTopics(topics);
    setStatusMsg('✓ News feed curated successfully');
    setTimeout(() => {
      onClose();
    }, 700);
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.scrim} />
        </TouchableWithoutFeedback>

        <Animated.View
          entering={SlideInDown.duration(240)}
          exiting={SlideOutDown.duration(200)}
          style={styles.sheet}
        >
          {/* Top Handle */}
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.headerBar}>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              activeOpacity={0.7}
              accessibilityLabel="Close news topic curator"
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>

            <View style={styles.centerBadge}>
              <Text style={styles.brandTitle}>
                <Text style={styles.brandAccent}>News Feed Curator</Text> · Preferences
              </Text>
              <Text style={styles.lockUrl}>Personalized Domain Intelligence</Text>
            </View>

            <View style={styles.countBadge}>
              <Text style={styles.countText}>{topics.length} Selected</Text>
            </View>
          </View>

          {/* Body */}
          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Explanatory Banner */}
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>🎯 CURATE YOUR NEWS INTERESTS</Text>
              <Text style={styles.infoText}>
                Enter the exact topics you want to track (e.g., <Text style={styles.infoBold}>World, Pune, Sports</Text>). NRYN AI synthesizes executive news strictly corresponding to your topics.
              </Text>
            </View>

            {/* 1. Active Topics Section */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>1. YOUR ACTIVE TOPICS</Text>
              <Text style={styles.sectionSub}>
                News will be generated and filtered strictly for these topics:
              </Text>

              <View style={styles.activeChipsRow}>
                {topics.map((t) => (
                  <View key={`active_${t}`} style={styles.activeChip}>
                    <Text style={styles.activeChipText}>#{t}</Text>
                    <TouchableOpacity
                      onPress={() => handleRemoveTopic(t)}
                      style={styles.removeBtn}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={styles.removeBtnText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                ))}
                {topics.length === 0 && (
                  <Text style={styles.emptyText}>No topics added yet. Pick from below or type a topic.</Text>
                )}
              </View>
            </View>

            {/* 2. Add Custom Topic Input */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>2. ADD CUSTOM TOPIC</Text>
              <Text style={styles.sectionSub}>
                Type any specific topic name (e.g. Electric Vehicles, Cricket, Pune Infrastructure, AI Startups):
              </Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.textInput}
                  value={customInput}
                  placeholder="e.g. Pune, World, Sports, AI..."
                  placeholderTextColor="#9ca9a1"
                  onChangeText={setCustomInput}
                  onSubmitEditing={handleAddCustomTopic}
                  returnKeyType="done"
                />
                <TouchableOpacity
                  style={styles.addBtn}
                  onPress={handleAddCustomTopic}
                  activeOpacity={0.8}
                >
                  <Text style={styles.addBtnText}>+ Add</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 3. Quick-Select Popular Topics */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>3. SUGGESTED EXECUTIVE TOPICS</Text>
              <Text style={styles.sectionSub}>
                Tap any category below to add or remove it from your feed:
              </Text>
              <View style={styles.popularChipsRow}>
                {POPULAR_TOPICS.map((pt) => {
                  const isSelected = topics.some((t) => t.toLowerCase() === pt.toLowerCase());
                  return (
                    <TouchableOpacity
                      key={`pop_${pt}`}
                      style={[
                        styles.popChip,
                        isSelected && styles.popChipSelected,
                      ]}
                      onPress={() => handleTogglePopular(pt)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.popChipSymbol, isSelected && styles.popChipSymbolSelected]}>
                        {isSelected ? '✓' : '+'}
                      </Text>
                      <Text
                        style={[
                          styles.popChipText,
                          isSelected && styles.popChipTextSelected,
                        ]}
                      >
                        {pt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Action Button */}
            <TouchableOpacity
              style={[styles.applyBtn, isCuratingNews && styles.applyBtnLoading]}
              onPress={handleApplyCurate}
              disabled={isCuratingNews}
              activeOpacity={0.8}
            >
              {isCuratingNews ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color="#ffffff" />
                  <Text style={styles.applyBtnText}>
                    ✨ NRYN AI Curating News Stories...
                  </Text>
                </View>
              ) : (
                <Text style={styles.applyBtnText}>
                  ⚡ Apply Topics & Curate News Feed
                </Text>
              )}
            </TouchableOpacity>

            {statusMsg ? (
              <Text style={styles.statusMsg}>{statusMsg}</Text>
            ) : null}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(26, 35, 30, 0.55)',
    justifyContent: 'flex-end',
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
  },
  sheet: {
    width: '100%',
    maxWidth: 580,
    alignSelf: 'center',
    height: '90%',
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    shadowColor: '#17221b',
    shadowOffset: { width: 0, height: -12 },
    shadowOpacity: 0.15,
    shadowRadius: 36,
    elevation: 24,
  },
  handle: {
    height: 4,
    width: 40,
    borderRadius: 99,
    backgroundColor: '#d6ded6',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#edf0eb',
    backgroundColor: '#f9faf6',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ebf1ea',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#dce5db',
  },
  closeBtnText: {
    fontSize: 15,
    color: '#3d4f43',
    fontWeight: '700',
  },
  centerBadge: {
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a261f',
  },
  brandAccent: {
    color: '#2d6a4f',
  },
  lockUrl: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#5e7365',
    marginTop: 1,
  },
  countBadge: {
    backgroundColor: '#e6ede6',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cddbcc',
  },
  countText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2b4d37',
  },
  scrollBody: {
    flex: 1,
    backgroundColor: '#fafbf8',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  infoCard: {
    backgroundColor: '#edf5ee',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cfe2d1',
    padding: 13,
    marginBottom: 14,
  },
  infoTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#244830',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  infoText: {
    fontSize: 12,
    color: '#3e5845',
    lineHeight: 17,
  },
  infoBold: {
    fontWeight: '700',
    color: '#193321',
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e4ebe2',
    padding: 14,
    marginBottom: 14,
    shadowColor: '#17221b',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#213828',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  sectionSub: {
    fontSize: 11.5,
    color: '#65786c',
    marginBottom: 10,
    lineHeight: 16,
  },
  activeChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e7f0e6',
    borderWidth: 1,
    borderColor: '#396d49',
    borderRadius: 20,
    paddingVertical: 5,
    paddingHorizontal: 11,
    gap: 6,
  },
  activeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1f452b',
  },
  removeBtn: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#cddfcf',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtnText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#244e33',
  },
  emptyText: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#899a8f',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textInput: {
    flex: 1,
    backgroundColor: '#f6f8f5',
    borderWidth: 1,
    borderColor: '#dce5db',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '600',
    color: '#1d2c22',
  },
  addBtn: {
    backgroundColor: '#2d6a4f',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  popularChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  popChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f2f6f2',
    borderWidth: 1,
    borderColor: '#d7e3d6',
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 11,
    gap: 5,
  },
  popChipSelected: {
    backgroundColor: '#e1ede0',
    borderColor: '#2b5e3a',
  },
  popChipSymbol: {
    fontSize: 12,
    fontWeight: '800',
    color: '#55725e',
  },
  popChipSymbolSelected: {
    color: '#265434',
  },
  popChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#3e5645',
  },
  popChipTextSelected: {
    color: '#193f25',
    fontWeight: '800',
  },
  applyBtn: {
    backgroundColor: '#264e36',
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#1a3324',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
  },
  applyBtnLoading: {
    backgroundColor: '#3b614c',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  applyBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  statusMsg: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2d6a4f',
    textAlign: 'center',
    marginTop: 8,
  },
});
