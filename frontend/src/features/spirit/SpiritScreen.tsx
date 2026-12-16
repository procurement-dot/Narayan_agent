import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useSpiritStore } from './spirit.store';
import { AppHeader } from '../navigation/AppHeader';
import { PillTabs } from '../../shared/components/PillTabs';
import { SpiritTab, SpiritCategory } from './spirit.types';
import { TRADITIONS_LIST } from './spirit.mock';
import { colors, radii, spacing, typography } from '../../shared/theme/tokens';
import { useToast } from '../../shared/components/Toast';

const SPIRIT_TABS: { id: SpiritTab; label: string }[] = [
  { id: 'mind', label: 'On your mind' },
  { id: 'lesson', label: "Today's lesson" },
  { id: 'meditate', label: 'Meditation' },
];

export const SpiritScreen: React.FC = () => {
  const {
    currentTab,
    setTab,
    category,
    setCategory,
    selectedTraditionId,
    setSelectedTraditionId,
    thoughtText,
    setThoughtText,
    perspectiveResponse,
    isLoadingPerspective,
    seekPerspective,
    clearThought,
    synthesis,
    loadSynthesis,
    keepIntention,
    practices,
    selectedPractice,
    selectPractice,
    meditationDuration,
    setMeditationDuration,
    isMeditating,
    toggleMeditation,
    resetMeditation,
    meditationSecondsLeft,
    meditationCompleted,
  } = useSpiritStore();

  const { showToast } = useToast();
  const [breathPhase, setBreathPhase] = useState<'inhale' | 'hold' | 'exhale' | 'witness'>('inhale');

  useEffect(() => {
    loadSynthesis();
  }, [loadSynthesis]);

  // Breathing visual cycle cadence
  useEffect(() => {
    if (!isMeditating) return;
    const interval = setInterval(() => {
      setBreathPhase((prev) => {
        if (prev === 'inhale') return 'hold';
        if (prev === 'hold') return 'exhale';
        if (prev === 'exhale') return 'witness';
        return 'inhale';
      });
    }, 4000);
    return () => clearInterval(interval);
  }, [isMeditating]);

  const mins = Math.floor(meditationSecondsLeft / 60);
  const secs = meditationSecondsLeft % 60;
  const timeFormatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const currentTraditions = TRADITIONS_LIST.filter((t) => t.category === category);
  const activeTradition =
    TRADITIONS_LIST.find((t) => t.id === selectedTraditionId) || currentTraditions[0];

  const handleKeepIntention = async () => {
    const saved = await keepIntention();
    showToast(
      saved ? "Intention saved to today's rhythm & calendar ✓" : 'Could not save the intention',
      saved ? 'success' : 'warning'
    );
  };

  return (
    <View style={styles.container}>
      <AppHeader
        kicker="INNER LIFE · A PRIVATE SPACE"
        title="Come as you are."
        subtitle="There is nothing to prove here. No performance."
      />

      <View style={styles.tabsContainer}>
        <PillTabs
          tabs={SPIRIT_TABS}
          activeTab={currentTab}
          onSelect={(t) => setTab(t as SpiritTab)}
        />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ===================== TAB 1: ON YOUR MIND ===================== */}
        {currentTab === 'mind' && (
          <View style={styles.section}>
            <View style={styles.card}>
              <Text style={styles.cardKicker}>PRIVATE SCRATCHPAD</Text>
              <Text style={styles.cardTitle}>What is on your mind?</Text>
              <Text style={styles.cardDesc}>
                A confession, an uncomfortable thought, gratitude, fear or anything you haven't said aloud.
              </Text>

              <TextInput
                style={styles.writeInput}
                placeholder="Start wherever you are..."
                value={thoughtText}
                onChangeText={setThoughtText}
                multiline
                numberOfLines={5}
                placeholderTextColor={colors.muted}
              />

              <View style={styles.privacyNote}>
                <Text style={styles.privacyText}>
                  🔒 Private scratchpad · Held in local memory · Zero data retention
                </Text>
              </View>

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={styles.eraseBtn}
                  onPress={() => {
                    clearThought();
                    showToast('Erased completely, no trace left', 'info');
                  }}
                >
                  <Text style={styles.eraseBtnText}>Erase, leave no trace</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.perspectiveBtn,
                    (!thoughtText.trim() || isLoadingPerspective) && styles.btnDisabled,
                  ]}
                  onPress={seekPerspective}
                  disabled={!thoughtText.trim() || isLoadingPerspective}
                >
                  {isLoadingPerspective ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.perspectiveBtnText}>Seek perspective ↗</Text>
                  )}
                </TouchableOpacity>
              </View>

              <View style={styles.divider} />

              {/* Category Selector: Spiritual vs Vedic Astro */}
              <View style={styles.categoryRow}>
                <TouchableOpacity
                  style={[
                    styles.categoryTab,
                    category === 'spiritual' && styles.categoryTabActive,
                  ]}
                  onPress={() => setCategory('spiritual')}
                >
                  <Text
                    style={[
                      styles.categoryTabText,
                      category === 'spiritual' && styles.categoryTabTextActive,
                    ]}
                  >
                    🧘‍♂️ अध्यात्म व मनन (Spiritual)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.categoryTab,
                    category === 'astro' && styles.categoryTabActive,
                  ]}
                  onPress={() => setCategory('astro')}
                >
                  <Text
                    style={[
                      styles.categoryTabText,
                      category === 'astro' && styles.categoryTabTextActive,
                    ]}
                  >
                    🪐 वैदिक ज्योतिष व कर्म (Astro)
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Traditions list */}
              <Text style={styles.sectionTitle}>
                {category === 'spiritual'
                  ? 'निवडा ग्रंथ किंवा तत्त्वज्ञ (Choose Master / Treatise)'
                  : 'निवडा वैदिक ज्योतिष ग्रंथ (Choose Astro Scripture)'}
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.traditionsScroll}
              >
                {currentTraditions.map((t) => {
                  const isSelected = selectedTraditionId === t.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      style={[
                        styles.traditionCard,
                        isSelected && styles.traditionCardActive,
                      ]}
                      onPress={() => setSelectedTraditionId(t.id)}
                    >
                      <Text style={styles.traditionIcon}>{t.icon}</Text>
                      <Text
                        style={[
                          styles.traditionName,
                          isSelected && styles.traditionNameActive,
                        ]}
                      >
                        {t.name}
                      </Text>
                      <Text
                        style={[
                          styles.traditionGranth,
                          isSelected && styles.traditionGranthActive,
                        ]}
                        numberOfLines={1}
                      >
                        {t.granth}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {activeTradition && (
                <View style={styles.traditionDetailBox}>
                  <Text style={styles.traditionDetailSubtitle}>
                    {activeTradition.subtitle}
                  </Text>
                  <Text style={styles.traditionDetailDesc}>
                    {activeTradition.description}
                  </Text>
                </View>
              )}

              {/* Structured Granth Response */}
              {perspectiveResponse && (
                <View style={styles.responseContainer}>
                  <View style={styles.responseHeader}>
                    <Text style={styles.responseBadge}>
                      {perspectiveResponse.category === 'astro'
                        ? '📜 वैदिक ज्योतिष व कर्म मार्गदर्शन'
                        : '🪷 अध्यात्म व आत्मजाणीव'}
                    </Text>
                    <Text style={styles.responseSource}>
                      {perspectiveResponse.authorOrSage}
                    </Text>
                  </View>

                  {/* 1. Scripture Sutra / Citation */}
                  {perspectiveResponse.sutraOrVerse ? (
                    <View style={styles.sutraBox}>
                      <Text style={styles.sutraLabel}>
                        {perspectiveResponse.sourceTitle} · मूळ सूत्र / श्लोक:
                      </Text>
                      <Text style={styles.sutraText}>
                        "{perspectiveResponse.sutraOrVerse}"
                      </Text>
                    </View>
                  ) : null}

                  {/* 2. Deep Insight */}
                  <View style={styles.insightBox}>
                    <Text style={styles.subHeading}>
                      {perspectiveResponse.category === 'astro'
                        ? '🔍 कर्म व ग्रह ऊर्जेचे सखोल विश्लेषण'
                        : '🔍 मनाचे थेट निरीक्षण व विश्लेषण'}
                    </Text>
                    <Text style={styles.insightText}>
                      {perspectiveResponse.insight}
                    </Text>
                  </View>

                  {/* 3. Actionable Sadhana or Remedy */}
                  {perspectiveResponse.practiceOrRemedy ? (
                    <View style={styles.remedyBox}>
                      <Text style={styles.subHeading}>
                        {perspectiveResponse.category === 'astro'
                          ? '🌿 सात्त्विक कर्म उपाय व आचरण'
                          : '🌿 आजची प्रत्यक्ष साधना / ध्यान प्रयोग'}
                      </Text>
                      <Text style={styles.remedyText}>
                        {perspectiveResponse.practiceOrRemedy}
                      </Text>
                    </View>
                  ) : null}

                  {/* 4. Contemplation Prompt */}
                  {perspectiveResponse.contemplationPrompt ? (
                    <View style={styles.promptBox}>
                      <Text style={styles.promptLabel}>आजचे चिंतन (Inquiry):</Text>
                      <Text style={styles.promptText}>
                        {perspectiveResponse.contemplationPrompt}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.responseActions}>
                    <TouchableOpacity
                      style={styles.keepIntentionBtn}
                      onPress={async () => {
                        await keepIntention(
                          perspectiveResponse.contemplationPrompt || perspectiveResponse.insight,
                          perspectiveResponse.authorOrSage
                        );
                        showToast('Intention saved to Calendar & Today rhythm ✓', 'success');
                      }}
                    >
                      <Text style={styles.keepIntentionText}>Keep this intention ✓</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.closeRespBtn}
                      onPress={clearThought}
                    >
                      <Text style={styles.closeRespText}>Close reflection</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          </View>
        )}

        {/* ===================== TAB 2: TODAY'S LESSON ===================== */}
        {currentTab === 'lesson' && (
          <View style={styles.section}>
            {/* Stats Overview */}
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{synthesis?.streakDays || 1} 🔥</Text>
                <Text style={styles.statLabel}>Day Streak</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{synthesis?.totalMinutesMeditated || 0}m</Text>
                <Text style={styles.statLabel}>Stillness</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{synthesis?.totalSessions || 0}</Text>
                <Text style={styles.statLabel}>Sessions</Text>
              </View>
            </View>

            <View style={styles.cardWarm}>
              <Text style={styles.cardKicker}>
                {synthesis?.todayLesson.tradition.toUpperCase()} ·{' '}
                {synthesis?.todayLesson.source.toUpperCase()}
              </Text>
              <Text style={styles.lessonHeading}>
                {synthesis?.todayLesson.title}
              </Text>
              <Text style={styles.lessonBody}>{synthesis?.todayLesson.body}</Text>

              {synthesis?.todayLesson.prompt ? (
                <View style={styles.lessonPromptBox}>
                  <Text style={styles.lessonPromptLabel}>A MOMENT OF PAUSE</Text>
                  <Text style={styles.lessonPromptText}>
                    {synthesis?.todayLesson.prompt}
                  </Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={styles.keepBtn}
                onPress={handleKeepIntention}
              >
                <Text style={styles.keepBtnText}>Keep this intention to Calendar ✓</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ===================== TAB 3: MEDITATION ===================== */}
        {currentTab === 'meditate' && (
          <View style={styles.section}>
            <View style={styles.card}>
              <Text style={styles.cardKicker}>VIGYAN BHAIRAV · NATURAL ATTENTION</Text>
              <Text style={styles.meditateHeading}>
                {selectedPractice.name}
              </Text>
              <Text style={styles.cardDesc}>{selectedPractice.guide}</Text>

              {/* Completed Banner */}
              {meditationCompleted && (
                <View style={styles.completedBanner}>
                  <Text style={styles.completedTitle}>✨ Practice Complete</Text>
                  <Text style={styles.completedSub}>
                    {meditationDuration} minutes logged to your inner life rhythm.
                  </Text>
                </View>
              )}

              {/* Breathing Countdown Ring */}
              <View style={styles.breathCenter}>
                <View
                  style={[
                    styles.breathRing,
                    isMeditating && styles.breathRingActive,
                  ]}
                >
                  <Text style={styles.timerText}>{timeFormatted}</Text>
                  <Text style={styles.timerSub}>
                    {isMeditating
                      ? breathPhase === 'inhale'
                        ? 'Breathe in...'
                        : breathPhase === 'hold'
                        ? 'Pause gently...'
                        : breathPhase === 'exhale'
                        ? 'Breathe out...'
                        : 'Just witness'
                      : 'just notice'}
                  </Text>
                </View>
              </View>

              {/* Duration Selectors */}
              <View style={styles.durationsRow}>
                {[2, 3, 5, 10, 15].map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[
                      styles.durationPill,
                      meditationDuration === d && styles.durationPillActive,
                    ]}
                    onPress={() => setMeditationDuration(d)}
                  >
                    <Text
                      style={[
                        styles.durationPillText,
                        meditationDuration === d && styles.durationPillTextActive,
                      ]}
                    >
                      {d} min
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Controls Row */}
              <View style={styles.timerActionsRow}>
                <TouchableOpacity
                  style={[
                    styles.meditateActionBtn,
                    isMeditating && styles.meditateActionBtnActive,
                  ]}
                  onPress={toggleMeditation}
                >
                  <Text style={styles.meditateActionText}>
                    {isMeditating ? 'Pause the practice Ⅱ' : 'Begin the practice ↗'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.resetBtn}
                  onPress={resetMeditation}
                >
                  <Text style={styles.resetBtnText}>Reset ↺</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.divider} />

              {/* Stillness Practices (Vigyan Bhairav 4 Doorways) */}
              <Text style={styles.sectionTitle}>Four doorways into stillness</Text>
              {practices.map((p, idx) => {
                const isCurrent = selectedPractice.id === p.id;
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[
                      styles.practiceCard,
                      isCurrent && styles.practiceCardActive,
                    ]}
                    onPress={() => selectPractice(p)}
                  >
                    <Text style={styles.practiceNum}>0{idx + 1}</Text>
                    <View style={styles.practiceBody}>
                      <Text
                        style={[
                          styles.practiceName,
                          isCurrent && styles.practiceNameActive,
                        ]}
                      >
                        {p.name}
                      </Text>
                      <Text style={styles.practiceDesc}>{p.desc}</Text>
                    </View>
                    <Text style={styles.practiceDur}>{p.duration}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  tabsContainer: {
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xxl,
  },
  section: {
    gap: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardWarm: {
    backgroundColor: colors.surfaceWarm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardKicker: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.muted,
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  cardDesc: {
    fontSize: 12,
    color: colors.muted,
    lineHeight: 18,
    marginTop: 4,
  },
  writeInput: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.borderDark,
    borderRadius: radii.md,
    padding: spacing.md,
    fontSize: 14,
    color: colors.ink,
    marginTop: spacing.md,
    minHeight: 110,
    textAlignVertical: 'top',
  },
  privacyNote: {
    marginVertical: spacing.xs,
  },
  privacyText: {
    fontSize: 11,
    color: colors.muted,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  eraseBtn: {
    paddingVertical: 8,
  },
  eraseBtnText: {
    fontSize: 12,
    color: colors.muted,
  },
  perspectiveBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: radii.pill,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  perspectiveBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: spacing.md,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: spacing.sm,
  },
  categoryTab: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.surfaceWarm,
    alignItems: 'center',
  },
  categoryTabActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  categoryTabText: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.inkSecondary,
  },
  categoryTabTextActive: {
    color: '#ffffff',
  },
  sectionTitle: {
    fontSize: 13,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
    marginBottom: spacing.xs,
    marginTop: 6,
  },
  traditionsScroll: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 6,
  },
  traditionCard: {
    width: 140,
    padding: 10,
    borderRadius: radii.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  traditionCardActive: {
    borderColor: colors.ink,
    backgroundColor: '#f3efe8',
  },
  traditionIcon: {
    fontSize: 20,
    marginBottom: 4,
  },
  traditionName: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  traditionNameActive: {
    color: colors.ink,
    fontWeight: '700',
  },
  traditionGranth: {
    fontSize: 10,
    color: colors.muted,
    marginTop: 2,
  },
  traditionGranthActive: {
    color: colors.accent,
  },
  traditionDetailBox: {
    backgroundColor: '#faf7f2',
    padding: 10,
    borderRadius: radii.md,
    marginTop: 8,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
  },
  traditionDetailSubtitle: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  traditionDetailDesc: {
    fontSize: 11,
    color: colors.muted,
    lineHeight: 16,
    marginTop: 2,
  },
  responseContainer: {
    backgroundColor: '#f7f5ef',
    borderRadius: radii.lg,
    padding: spacing.md,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: '#e5dec9',
  },
  responseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  responseBadge: {
    fontSize: 10,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.accent,
    letterSpacing: 0.5,
  },
  responseSource: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.ink,
  },
  sutraBox: {
    backgroundColor: '#efe9da',
    padding: 10,
    borderRadius: radii.md,
    marginBottom: 10,
  },
  sutraLabel: {
    fontSize: 10,
    color: colors.muted,
    marginBottom: 3,
  },
  sutraText: {
    fontSize: 13,
    fontFamily: typography.fontFamily.serifRegular,
    color: colors.ink,
    lineHeight: 18,
    fontWeight: '600',
  },
  subHeading: {
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.inkSecondary,
    marginBottom: 3,
  },
  insightBox: {
    marginBottom: 10,
  },
  insightText: {
    fontSize: 12,
    color: colors.ink,
    lineHeight: 18,
  },
  remedyBox: {
    backgroundColor: '#eaf1ea',
    padding: 10,
    borderRadius: radii.md,
    marginBottom: 10,
  },
  remedyText: {
    fontSize: 12,
    color: '#264e29',
    lineHeight: 18,
  },
  promptBox: {
    paddingVertical: 4,
    marginBottom: 10,
  },
  promptLabel: {
    fontSize: 10,
    color: colors.muted,
  },
  promptText: {
    fontSize: 12,
    fontStyle: 'italic',
    color: colors.ink,
    lineHeight: 17,
  },
  responseActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  keepIntentionBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
  },
  keepIntentionText: {
    color: '#ffffff',
    fontSize: 11,
    fontFamily: typography.fontFamily.uiMedium,
  },
  closeRespBtn: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  closeRespText: {
    fontSize: 11,
    color: colors.muted,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: spacing.xs,
  },
  statBox: {
    flex: 1,
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
  },
  statNum: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  statLabel: {
    fontSize: 10,
    color: colors.muted,
    marginTop: 2,
  },
  lessonHeading: {
    fontSize: 18,
    fontFamily: typography.fontFamily.serifRegular,
    color: colors.ink,
    lineHeight: 24,
    marginTop: 6,
  },
  lessonBody: {
    fontSize: 13,
    color: colors.inkSecondary,
    lineHeight: 20,
    marginTop: spacing.sm,
  },
  lessonPromptBox: {
    backgroundColor: colors.bg,
    padding: 10,
    borderRadius: radii.md,
    marginTop: 12,
    borderLeftWidth: 3,
    borderLeftColor: colors.ink,
  },
  lessonPromptLabel: {
    fontSize: 10,
    letterSpacing: 1,
    color: colors.muted,
  },
  lessonPromptText: {
    fontSize: 12,
    color: colors.ink,
    marginTop: 2,
    fontStyle: 'italic',
  },
  keepBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: radii.pill,
    alignSelf: 'flex-start',
    marginTop: spacing.md,
  },
  keepBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
  },
  meditateHeading: {
    fontSize: 16,
    fontFamily: typography.fontFamily.serifRegular,
    color: colors.ink,
    marginTop: 4,
  },
  completedBanner: {
    backgroundColor: '#e7f5e9',
    padding: 10,
    borderRadius: radii.md,
    marginTop: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#34863c',
  },
  completedTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1f5f26',
  },
  completedSub: {
    fontSize: 11,
    color: '#2e6b36',
    marginTop: 2,
  },
  breathCenter: {
    alignItems: 'center',
    marginVertical: spacing.lg,
  },
  breathRing: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 2,
    borderColor: colors.borderDark,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  breathRingActive: {
    borderColor: colors.accent,
    backgroundColor: '#faf6f4',
    transform: [{ scale: 1.05 }],
  },
  timerText: {
    fontSize: 28,
    fontFamily: typography.fontFamily.monoRegular,
    color: colors.ink,
  },
  timerSub: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 4,
  },
  durationsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: spacing.md,
  },
  durationPill: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  durationPillActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  durationPillText: {
    fontSize: 11,
    color: colors.inkSecondary,
  },
  durationPillTextActive: {
    color: '#ffffff',
  },
  timerActionsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  meditateActionBtn: {
    flex: 1,
    backgroundColor: colors.ink,
    paddingVertical: 12,
    borderRadius: radii.pill,
    alignItems: 'center',
  },
  meditateActionBtnActive: {
    backgroundColor: colors.accent,
  },
  meditateActionText: {
    color: '#ffffff',
    fontSize: 13,
    fontFamily: typography.fontFamily.uiMedium,
  },
  resetBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderDark,
    backgroundColor: colors.bg,
  },
  resetBtnText: {
    fontSize: 12,
    color: colors.inkSecondary,
  },
  practiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginTop: spacing.xs,
  },
  practiceCardActive: {
    borderColor: colors.ink,
    backgroundColor: '#f3efe8',
  },
  practiceNum: {
    fontSize: 12,
    color: colors.muted,
    marginRight: spacing.sm,
    fontFamily: typography.fontFamily.monoRegular,
  },
  practiceBody: {
    flex: 1,
  },
  practiceName: {
    fontSize: 12,
    fontFamily: typography.fontFamily.uiMedium,
    color: colors.ink,
  },
  practiceNameActive: {
    fontWeight: '700',
  },
  practiceDesc: {
    fontSize: 10,
    color: colors.muted,
    marginTop: 2,
  },
  practiceDur: {
    fontSize: 11,
    color: colors.muted,
    marginLeft: spacing.xs,
  },
});
