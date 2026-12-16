import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Easing,
  Platform,
  Dimensions,
} from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Rect } from 'react-native-svg';
import { useKickstartStore } from './kickstart.store';
import { useNavigationStore } from '../navigation/navigation.store';
import { useToast } from '../../shared/components/Toast';
import { KickstartTab, HourlyWeatherPoint, NewsArticle, WeatherInfo } from './kickstart.types';
import { InAppWeatherSheet } from './components/InAppWeatherSheet';
import { InAppNewsSheet } from './components/InAppNewsSheet';
import { InAppHoroscopeSheet } from './components/InAppHoroscopeSheet';
import { InAppNewsTopicModal } from './components/InAppNewsTopicModal';

const TABS: { id: KickstartTab; label: string }[] = [
  { id: 'today', label: '◷  All' },
  { id: 'weather', label: '☼  Weather' },
  { id: 'news', label: '✳  News' },
  { id: 'astro', label: '☾  Horoscope' },
];

interface SelectedWeatherItem {
  type: 'weather' | 'news';
  weatherPoint?: HourlyWeatherPoint;
  weatherOverall?: WeatherInfo;
  newsArticle?: NewsArticle;
}

interface TickerItemDisplay {
  id: string;
  tag: string;
  headline: string;
  isPrimary?: boolean;
  rawType: 'weather' | 'news' | 'astro' | 'routine';
  weatherPoint?: HourlyWeatherPoint;
  newsArticle?: NewsArticle;
}

const SCREEN_HEIGHT = Dimensions.get('window').height;

export const KickstartScreen: React.FC = () => {
  const {
    currentTab,
    setTab,
    weather,
    news,
    astro,
    timeline,
    selectedTopics,
    fetchKickstartData,
  } = useKickstartStore();
  const { goBack } = useNavigationStore();
  const { showToast } = useToast();

  const [isPaused, setIsPaused] = useState(false);
  const [selectedWeatherItem, setSelectedWeatherItem] = useState<SelectedWeatherItem | null>(null);
  const [selectedNewsArticle, setSelectedNewsArticle] = useState<NewsArticle | null>(null);
  const [isHoroscopeSheetVisible, setIsHoroscopeSheetVisible] = useState(false);
  const [isNewsTopicModalVisible, setIsNewsTopicModalVisible] = useState(false);

  // Animated vertical translateY for continuous teleprompter roll
  const scrollAnim = useRef(new Animated.Value(0)).current;
  const animRunningRef = useRef<Animated.CompositeAnimation | null>(null);
  const currentOffsetRef = useRef(0);
  const totalContentHeightRef = useRef(1200);

  useEffect(() => {
    fetchKickstartData();
  }, [fetchKickstartData]);

  // Build the list of ticker items based on active tab
  const getTickerItems = (): TickerItemDisplay[] => {
    if (currentTab === 'weather') {
      const hourly =
        weather?.hourly && weather.hourly.length > 0
          ? weather.hourly
          : [
              { time: 'IR', condition: 'IMD Doppler Radar · Pune & Western Ghats Sector', tempC: 24, isRadar: true },
              { time: '06', condition: '24°C · Mild haze · AQI 52 (Good) · Wind 6 km/h WNW', tempC: 24, rainChancePct: 10, humidityPct: 56, aqi: 52 },
              { time: '09', condition: '26°C · Clear & sunny · UV Index 3 · Pleasant running conditions', tempC: 26, rainChancePct: 5, humidityPct: 48, aqi: 64 },
              { time: '12', condition: '29°C · Peak afternoon daylight · Light breeze 9 km/h', tempC: 29, rainChancePct: 10, humidityPct: 42, aqi: 72 },
              { time: '15', condition: '28°C · Partly sunny · Low humidity 45% · Normal commute', tempC: 28, rainChancePct: 15, humidityPct: 45, aqi: 60 },
              { time: '18', condition: '26°C · Sunset 18:15 · Golden hour twilight · Wind 7 km/h', tempC: 26, rainChancePct: 10, humidityPct: 54, aqi: 58 },
              { time: '20', condition: '23°C · Crisp evening skies · Optimal walking outlook', tempC: 23, rainChancePct: 5, humidityPct: 58, aqi: 50 },
            ];
      return hourly.map((h, i) => ({
        id: `w_${i}_${h.time}`,
        tag: h.time,
        headline: h.condition,
        isPrimary: i === 0 || i === 1 || i === 4,
        rawType: 'weather',
        weatherPoint: h,
      }));
    }

    if (currentTab === 'news') {
      const genericWords = [
        'headlines',
        'world',
        'india',
        'pune',
        'pune local',
        'local',
        'interests',
        'your interests',
      ];

      return (news || []).map((n, i) => {
        const titleLower = (n.title || '').trim().toLowerCase();
        const isGeneric = !n.title || genericWords.includes(titleLower);
        const headlineText = isGeneric && n.detail ? n.detail : n.title;
        const categoryTag = (n.category || 'NEWS').toUpperCase();

        return {
          id: n.id,
          tag: categoryTag,
          headline: headlineText,
          isPrimary: i % 2 === 1,
          rawType: 'news',
          newsArticle: {
            ...n,
            title: headlineText,
          },
        };
      });
    }

    if (currentTab === 'astro') {
      const astroList = [
        { tag: 'TRANSIT', headline: 'Chandra Kundali & Nakshatra Transit: Strategic Alignment', isPrimary: true },
        { tag: 'MUHURAT', headline: 'Abhijit Muhurat: Peak leverage operational window', isPrimary: false },
        { tag: 'DISCERN', headline: 'Observe reactions before concluding negotiations', isPrimary: true },
        { tag: 'HARMONY', headline: 'Steady execution through planetary balance', isPrimary: false },
        { tag: 'PANCHANGA', headline: 'Shukla Paksha · Auspicious morning momentum', isPrimary: false },
        { tag: 'KUNDALI', headline: 'Explore Vedic planetary transits & birth chart analysis', isPrimary: true },
      ];

      return astroList.map((a, i) => ({
        id: `astro_${i}_${a.tag}`,
        tag: a.tag,
        headline: a.headline,
        isPrimary: a.isPrimary,
        rawType: 'astro' as const,
      }));
    }

    // Tab 'today' / 'All' — interconnected daily routine + Weather, News & Horoscope headlines
    const hourlyWeather = weather?.hourly || [];
    const morningWeather =
      hourlyWeather.find((h) => h.time === '09') ||
      hourlyWeather.find((h) => h.time === '06') ||
      { time: '09', condition: '26°C · Clear & sunny · Pleasant morning', tempC: 26, rainChancePct: 5, humidityPct: 48, aqi: 64 };
    const afternoonWeather =
      hourlyWeather.find((h) => h.isRadar || h.time === 'IR') ||
      hourlyWeather.find((h) => h.time === '15') ||
      { time: 'IR', condition: 'View official IMD satellite', tempC: 24, isRadar: true };

    const newsList = news || [];
    const astroList = astro || [];

    const dailyRoutine = [
      { id: 'r1', timeSlot: '07:00', title: 'Wake up & Freshen up', detail: 'Drink water and light stretching', isEmphasized: true },
      { id: 'r2', timeSlot: '07:30', title: 'Morning Walk', detail: '30 mins fresh air & exercise', isEmphasized: false },
      { id: 'r3', timeSlot: '10:00', title: 'Breakfast', detail: 'Healthy breakfast & morning tea', isEmphasized: true },
      { id: 'r4', timeSlot: '13:00', title: 'Lunch', detail: 'Balanced lunch & short rest', isEmphasized: true },
      { id: 'r5', timeSlot: '16:30', title: 'Evening Break', detail: 'Tea & 15 mins away from screens', isEmphasized: false },
      { id: 'r6', timeSlot: '21:00', title: 'Dinner', detail: 'Light dinner & family time', isEmphasized: true },
      { id: 'r7', timeSlot: '22:30', title: 'Sleep', detail: 'Wind down and rest well', isEmphasized: false },
    ];

    const routineItems: TickerItemDisplay[] = dailyRoutine.map((t) => ({
      id: `routine_${t.id}`,
      tag: `${t.timeSlot} · ROUTINE`,
      headline: t.detail ? `${t.title} · ${t.detail}` : t.title,
      isPrimary: t.isEmphasized,
      rawType: 'routine' as const,
    }));

    const interleavedItems: { sortKey: string; item: TickerItemDisplay }[] = [
      ...routineItems.map((item, idx) => ({
        sortKey: item.tag.slice(0, 5) || `0${idx}:00`,
        item,
      })),
      {
        sortKey: '08:00',
        item: {
          id: 'all_weather_08',
          tag: '08:00 · ☼ WEATHER',
          headline: morningWeather.condition,
          isPrimary: false,
          rawType: 'weather',
          weatherPoint: morningWeather,
        },
      },
      ...(newsList[0]
        ? [
            {
              sortKey: '09:00',
              item: {
                id: `all_news_${newsList[0].id}`,
                tag: `09:00 · ✳ NEWS · ${(newsList[0].category || 'NEWS').toUpperCase()}`,
                headline: newsList[0].title,
                isPrimary: true,
                rawType: 'news' as const,
                newsArticle: newsList[0],
              },
            },
          ]
        : []),
      {
        sortKey: '11:00',
        item: {
          id: 'all_astro_11',
          tag: '11:00 · ☾ HOROSCOPE',
          headline: astroList[0]
            ? `${astroList[0].title} · ${astroList[0].detail}`
            : 'Chandra Kundali & Nakshatra Transit: Strategic Alignment',
          isPrimary: false,
          rawType: 'astro',
        },
      },
      ...(newsList[1]
        ? [
            {
              sortKey: '12:00',
              item: {
                id: `all_news_${newsList[1].id}`,
                tag: `12:00 · ✳ NEWS · ${(newsList[1].category || 'NEWS').toUpperCase()}`,
                headline: newsList[1].title,
                isPrimary: true,
                rawType: 'news' as const,
                newsArticle: newsList[1],
              },
            },
          ]
        : []),
      {
        sortKey: '15:00',
        item: {
          id: 'all_weather_15',
          tag: '15:00 · ☼ WEATHER',
          headline: afternoonWeather.condition,
          isPrimary: false,
          rawType: 'weather',
          weatherPoint: afternoonWeather,
        },
      },
      ...(newsList[2]
        ? [
            {
              sortKey: '17:00',
              item: {
                id: `all_news_${newsList[2].id}`,
                tag: `17:00 · ✳ NEWS · ${(newsList[2].category || 'NEWS').toUpperCase()}`,
                headline: newsList[2].title,
                isPrimary: true,
                rawType: 'news' as const,
                newsArticle: newsList[2],
              },
            },
          ]
        : []),
      {
        sortKey: '19:00',
        item: {
          id: 'all_astro_19',
          tag: '19:00 · ☾ HOROSCOPE',
          headline: astroList[1]
            ? `${astroList[1].title} · ${astroList[1].detail}`
            : 'Abhijit Muhurat: High-Leverage Operational Window',
          isPrimary: false,
          rawType: 'astro',
        },
      },
    ];

    return interleavedItems
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map((entry) => entry.item);
  };

  const rawItems = getTickerItems();
  // Duplicate array so it rolls in an infinite seamless loop
  const displayItems = [...rawItems, ...rawItems];

  // Start continuous upward roll animation
  const startRollAnimation = (startFromOffset = 0) => {
    if (animRunningRef.current) {
      animRunningRef.current.stop();
    }

    const distance = totalContentHeightRef.current;
    if (distance <= 0) return;

    // Slower comfortable scroll for 'All' tab (~75s), ~36s for single-category tabs
    const loopDurationMs = currentTab === 'today' ? 75000 : 36000;
    const minDurationMs = currentTab === 'today' ? 15000 : 8000;
    const remainingDistance = distance - Math.abs(startFromOffset);
    const duration = Math.max(minDurationMs, (remainingDistance / distance) * loopDurationMs);

    animRunningRef.current = Animated.timing(scrollAnim, {
      toValue: -distance,
      duration: duration,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
    });

    animRunningRef.current.start(({ finished }) => {
      if (finished) {
        scrollAnim.setValue(0);
        currentOffsetRef.current = 0;
        startRollAnimation(0);
      }
    });
  };

  // Pause the roll
  const pauseRoll = () => {
    setIsPaused(true);
    if (animRunningRef.current) {
      animRunningRef.current.stop();
    }
  };

  // Resume or start
  const resumeRoll = () => {
    setIsPaused(false);
    startRollAnimation(currentOffsetRef.current);
  };

  // Restart from top
  const restartRoll = () => {
    setIsPaused(false);
    scrollAnim.setValue(0);
    currentOffsetRef.current = 0;
    startRollAnimation(0);
  };

  // Track animated offset listener for accurate resume
  useEffect(() => {
    const listenerId = scrollAnim.addListener(({ value }) => {
      currentOffsetRef.current = value;
    });
    return () => {
      scrollAnim.removeListener(listenerId);
    };
  }, [scrollAnim]);

  // Restart roll whenever the tab changes (unless a detail sheet is open)
  useEffect(() => {
    scrollAnim.setValue(0);
    currentOffsetRef.current = 0;
    const isSheetOpen = Boolean(selectedWeatherItem || selectedNewsArticle || isHoroscopeSheetVisible);
    if (isSheetOpen) {
      setIsPaused(true);
      if (animRunningRef.current) {
        animRunningRef.current.stop();
      }
      return;
    }
    setIsPaused(false);
    const timer = setTimeout(() => {
      startRollAnimation(0);
    }, 150);
    return () => clearTimeout(timer);
  }, [currentTab]);

  const handleItemPress = (item: TickerItemDisplay) => {
    if (item.rawType === 'routine') {
      return;
    }
    pauseRoll();
    if (item.rawType === 'astro') {
      if (currentTab !== 'astro') setTab('astro');
      setIsHoroscopeSheetVisible(true);
    } else if (item.rawType === 'news' && item.newsArticle) {
      if (currentTab !== 'news') setTab('news');
      setSelectedNewsArticle(item.newsArticle);
    } else if (item.rawType === 'weather') {
      if (currentTab !== 'weather') setTab('weather');
      setSelectedWeatherItem({
        type: 'weather',
        weatherPoint: item.weatherPoint,
        weatherOverall: weather || undefined,
      });
    }
  };

  return (
    <View style={styles.container}>
      {/* 1. Header Bar: Minimal Authentic Navigation */}
      <View style={styles.headerBar}>
        <TouchableOpacity
          onPress={goBack}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Go back"
        >
          <Text style={styles.headerTitle}>‹   Kickstart</Text>
        </TouchableOpacity>
      </View>

      {/* 2. Top Pill Filter Tabs */}
      <View style={styles.pillsRow}>
        {TABS.map((tab) => {
          const isActive = currentTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.pill, isActive && styles.pillActive]}
              onPress={() => {
                if (tab.id === 'news' && currentTab === 'news') {
                  pauseRoll();
                  setIsNewsTopicModalVisible(true);
                } else {
                  setTab(tab.id);
                }
              }}
              activeOpacity={0.7}
            >
              <Text style={[styles.pillText, isActive && styles.pillTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 2B. News Topics Curator Bar (shown when on News tab) */}
      {currentTab === 'news' && (
        <TouchableOpacity
          style={styles.newsTopicBar}
          onPress={() => {
            pauseRoll();
            setIsNewsTopicModalVisible(true);
          }}
          activeOpacity={0.8}
        >
          <View style={styles.newsTopicBarLeft}>
            <Text style={styles.newsTopicBarIcon}>🎯</Text>
            <Text style={styles.newsTopicBarLabel} numberOfLines={1}>
              Topics: <Text style={styles.newsTopicBarBold}>{(selectedTopics || ['World', 'Pune', 'Sports']).join(' · ')}</Text>
            </Text>
          </View>
          <View style={styles.newsTopicBarBtn}>
            <Text style={styles.newsTopicBarBtnText}>⚙️ Filter Topics</Text>
          </View>
        </TouchableOpacity>
      )}

      {/* 3. The Continuous Rolling Teleprompter Viewport */}
      <View
        style={styles.scrollbox}
        onTouchStart={pauseRoll}
        onTouchEnd={() => {
          if (!isPaused) resumeRoll();
        }}
      >
        <Animated.View
          style={[
            styles.scrolltrack,
            {
              transform: [{ translateY: scrollAnim }],
            },
          ]}
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            if (h > 0) {
              totalContentHeightRef.current = h / 2;
            }
          }}
        >
          {displayItems.map((item, idx) => {
            const isHighlight = item.isPrimary;
            return (
              <TouchableOpacity
                key={`${item.id}_${idx}`}
                style={styles.tickerRow}
                onPress={() => handleItemPress(item)}
                activeOpacity={0.65}
              >
                <Text style={styles.tickerTag}>{item.tag}</Text>
                <Text
                  style={[
                    styles.tickerHeadline,
                    isHighlight && styles.tickerHeadlineEmph,
                  ]}
                  numberOfLines={3}
                >
                  {item.headline}
                </Text>
              </TouchableOpacity>
            );
          })}
        </Animated.View>

        {/* Top Fade Gradient Mask */}
        <View style={styles.maskTop} pointerEvents="none">
          <Svg height="100%" width="100%">
            <Defs>
              <SvgGradient id="topFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#f9faf5" stopOpacity="1" />
                <Stop offset="40%" stopColor="#f9faf5" stopOpacity="0.8" />
                <Stop offset="100%" stopColor="#f9faf5" stopOpacity="0" />
              </SvgGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#topFade)" />
          </Svg>
        </View>

        {/* Bottom Fade Gradient Mask */}
        <View style={styles.maskBottom} pointerEvents="none">
          <Svg height="100%" width="100%">
            <Defs>
              <SvgGradient id="bottomFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#f9faf5" stopOpacity="0" />
                <Stop offset="60%" stopColor="#f9faf5" stopOpacity="0.8" />
                <Stop offset="100%" stopColor="#f9faf5" stopOpacity="1" />
              </SvgGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#bottomFade)" />
          </Svg>
        </View>

        {/* 4. Floating Action Controls (Pause / Play & Restart) */}
        <View style={styles.feedTools}>
          <TouchableOpacity
            style={styles.toolBtn}
            onPress={isPaused ? resumeRoll : pauseRoll}
            activeOpacity={0.8}
          >
            <Text style={styles.toolBtnText}>
              {isPaused ? '▶ Play' : 'Ⅱ Pause'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.toolBtn}
            onPress={restartRoll}
            activeOpacity={0.8}
          >
            <Text style={styles.toolBtnText}>↺ Restart</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 5. Dedicated In-App Weather Intelligence Sheet (Opened on Weather Tap) */}
      <InAppWeatherSheet
        visible={Boolean(selectedWeatherItem)}
        weatherPoint={selectedWeatherItem?.weatherPoint}
        weatherOverall={selectedWeatherItem?.weatherOverall}
        onClose={() => {
          setSelectedWeatherItem(null);
          resumeRoll();
        }}
      />

      {/* 6. Option 1: In-App Google News Sheet (Opened on News Tap) */}
      <InAppNewsSheet
        visible={Boolean(selectedNewsArticle)}
        article={selectedNewsArticle}
        onClose={() => {
          setSelectedNewsArticle(null);
          resumeRoll();
        }}
        onOpenTopicModal={() => {
          pauseRoll();
          setIsNewsTopicModalVisible(true);
        }}
      />

      {/* 7. Dedicated In-App Horoscope & Astro Intelligence Sheet */}
      <InAppHoroscopeSheet
        visible={isHoroscopeSheetVisible}
        onClose={() => {
          setIsHoroscopeSheetVisible(false);
          resumeRoll();
        }}
      />

      {/* 8. Dedicated In-App News Topics Curator Form Modal */}
      <InAppNewsTopicModal
        visible={isNewsTopicModalVisible}
        onClose={() => {
          setIsNewsTopicModalVisible(false);
          resumeRoll();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9faf5', // Authentic calm off-white / sage tint
  },
  headerBar: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
    backgroundColor: '#f9faf5',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#313c35',
    letterSpacing: -0.4,
  },
  pillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#f9faf5',
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#e2e6df',
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
  },
  pillActive: {
    backgroundColor: '#e3ede4',
    borderColor: '#7d9786',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#5e6d64',
  },
  pillTextActive: {
    color: '#30443a',
    fontWeight: '700',
  },
  newsTopicBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#edf5ee',
    marginHorizontal: 20,
    marginBottom: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cee0d1',
    shadowColor: '#17281e',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  newsTopicBarLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginRight: 8,
  },
  newsTopicBarIcon: {
    fontSize: 13,
  },
  newsTopicBarLabel: {
    fontSize: 11.5,
    color: '#47614e',
    fontWeight: '500',
  },
  newsTopicBarBold: {
    color: '#1d3e26',
    fontWeight: '700',
  },
  newsTopicBarBtn: {
    backgroundColor: '#ffffff',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#bcd2c0',
  },
  newsTopicBarBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#264d32',
  },
  scrollbox: {
    flex: 1,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#f9faf5',
  },
  scrolltrack: {
    paddingTop: SCREEN_HEIGHT * 0.15,
    paddingBottom: SCREEN_HEIGHT * 0.45,
    paddingHorizontal: 24,
  },
  tickerRow: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#edf0e9',
  },
  tickerTag: {
    fontSize: 12,
    fontWeight: '500',
    color: '#9da9a0',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  tickerHeadline: {
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 34,
    letterSpacing: -1.2,
    color: '#c6cac2', // Faded subtle items by default
  },
  tickerHeadlineEmph: {
    color: '#313c35', // Prominent dark text for active/highlight items
  },
  maskTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 70,
  },
  maskBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 90,
  },
  feedTools: {
    position: 'absolute',
    bottom: 28,
    right: 82,
    zIndex: 10,
    flexDirection: 'row',
    gap: 8,
  },
  toolBtn: {
    backgroundColor: 'rgba(241, 245, 238, 0.95)',
    borderWidth: 1,
    borderColor: '#dde7dd',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 30,
    shadowColor: '#263b30',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  toolBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#53675a',
  },
});
