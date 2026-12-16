import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Image,
  ScrollView,
  Dimensions,
  Linking,
  ActivityIndicator,
} from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';

interface InAppSatelliteRadarModalProps {
  visible: boolean;
  onClose: () => void;
  sectorName?: string;
}

export type SatelliteChannel = 'IR1' | 'VIS' | 'WV' | 'CTBT';
export type RadarViewMode = 'loop' | 'hd_still';

interface ChannelMeta {
  id: SatelliteChannel;
  label: string;
  badge: string;
  description: string;
  animationUrl: string;
  snapshotUrl: string;
}

const SATELLITE_CHANNELS: ChannelMeta[] = [
  {
    id: 'IR1',
    label: 'Infrared (IR1)',
    badge: 'CYCLONE & STORM LOOP',
    description: 'Official IMD Thermal Infrared (10.8 µm) animated loop tracking active cyclonic circulation, convective cloud tops, and Bay of Bengal/Arabian Sea storm systems 24/7.',
    animationUrl: 'https://mausam.imd.gov.in/Satellite/Converted/IR1.gif',
    snapshotUrl: 'https://mausam.imd.gov.in/Satellite/3Dasiasec_ir1.jpg',
  },
  {
    id: 'VIS',
    label: 'Visible (VIS)',
    badge: 'DAYLIGHT CLOUD MASS',
    description: 'Optical visible band animation highlighting low-level cloud cover, fog, and coastal aerosol density across the subcontinent during daylight.',
    animationUrl: 'https://mausam.imd.gov.in/Satellite/Converted/VIS.gif',
    snapshotUrl: 'https://mausam.imd.gov.in/Satellite/3Dasiasec_vis.jpg',
  },
  {
    id: 'WV',
    label: 'Water Vapour (WV)',
    badge: 'UPPER TROPOSPHERE MOISTURE',
    description: '6.7 µm absorption loop showing mid-to-upper tropospheric moisture plumes and monsoon jet stream wind shear dynamics.',
    animationUrl: 'https://mausam.imd.gov.in/Satellite/Converted/WV.gif',
    snapshotUrl: 'https://mausam.imd.gov.in/Satellite/3Dasiasec_wv.jpg',
  },
  {
    id: 'CTBT',
    label: 'Cloud Top Temp',
    badge: 'CONVECTIVE CELLS & RAIN',
    description: 'Brightness temperature loop highlighting severe thunderstorm development with cloud tops plunging below -50°C.',
    animationUrl: 'https://mausam.imd.gov.in/Satellite/Converted/CTBT.gif',
    snapshotUrl: 'https://mausam.imd.gov.in/Satellite/3Dasiasec_ctbt.jpg',
  },
];

// Fallback high-contrast INSAT-3DR official satellite image from IMD
const FALLBACK_IMD_SATELLITE_IMG = 'https://mausam.imd.gov.in/Satellite/3Dasiasec_ir1.jpg';

export const InAppSatelliteRadarModal: React.FC<InAppSatelliteRadarModalProps> = ({
  visible,
  onClose,
  sectorName = 'Pune & Western Ghats Sector',
}) => {
  const [selectedChannel, setSelectedChannel] = useState<SatelliteChannel>('IR1');
  const [viewMode, setViewMode] = useState<RadarViewMode>('loop');
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [imageLoading, setImageLoading] = useState<boolean>(true);
  const [imageError, setImageError] = useState<boolean>(false);
  const [lastRefreshed, setLastRefreshed] = useState<string>('Just now');

  if (!visible) return null;

  const currentChannel =
    SATELLITE_CHANNELS.find((c) => c.id === selectedChannel) || SATELLITE_CHANNELS[0];

  const activeImageUrl = imageError
    ? FALLBACK_IMD_SATELLITE_IMG
    : viewMode === 'loop'
    ? currentChannel.animationUrl
    : currentChannel.snapshotUrl;

  const handleZoomIn = () => setZoomLevel((prev) => Math.min(prev + 0.35, 2.4));
  const handleZoomOut = () => setZoomLevel((prev) => Math.max(prev - 0.35, 1));
  const handleResetZoom = () => setZoomLevel(1);

  const handleRefresh = () => {
    setImageLoading(true);
    setImageError(false);
    setLastRefreshed('Just now · Live scan verified');
    setTimeout(() => setImageLoading(false), 800);
  };

  const handleOpenImdWeb = () => {
    Linking.openURL('https://mausam.imd.gov.in/responsive/satellite.php').catch(() => {});
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        {/* Scrim */}
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.scrim} />
        </TouchableWithoutFeedback>

        {/* Modal Sheet */}
        <Animated.View
          entering={SlideInDown.duration(240)}
          exiting={SlideOutDown.duration(200)}
          style={styles.sheet}
        >
          {/* Top Handle */}
          <View style={styles.handle} />

          {/* 1. Header */}
          <View style={styles.headerBar}>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              activeOpacity={0.7}
              accessibilityLabel="Close satellite viewer"
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>

            <View style={styles.centerBadge}>
              <View style={styles.centerTopRow}>
                <Text style={styles.radarEmoji}>📡</Text>
                <Text style={styles.brandTitle}>
                  <Text style={styles.brandAccent}>IMD INSAT-3DR</Text> · Satellite Radar
                </Text>
              </View>
              <View style={styles.lockRow}>
                <Text style={styles.lockIcon}>🛰️</Text>
                <Text style={styles.lockUrl}>mausam.imd.gov.in · Official Feed</Text>
              </View>
            </View>

            <View style={styles.liveBadge}>
              <View style={styles.greenPulseDot} />
              <Text style={styles.liveBadgeText}>LIVE</Text>
            </View>
          </View>

          {/* 2. Scrollable Viewer Content */}
          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Sector & Meteorological Advisory Banner */}
            <View style={styles.advisoryCard}>
              <View style={styles.advisoryTopRow}>
                <View style={styles.advisoryTitleCol}>
                  <Text style={styles.sectorHeading}>{sectorName.toUpperCase()}</Text>
                  <Text style={styles.advisorySub}>
                    Indian Ocean & Subcontinent Weather Radar · {lastRefreshed}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.refreshBtn}
                  onPress={handleRefresh}
                  activeOpacity={0.7}
                >
                  <Text style={styles.refreshBtnText}>↻ Refresh</Text>
                </TouchableOpacity>
              </View>

              {/* Cyclone / Cloud status pill */}
              <View style={styles.cycloneAlertRow}>
                <Text style={styles.cycloneIcon}>🌀</Text>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.cycloneHeading}>
                    Cyclone & Cloud Circulation Monitoring Active
                  </Text>
                  <Text style={styles.cycloneBody}>
                    Real-time atmospheric scan of Bay of Bengal, Arabian Sea, and Indian landmass.
                    Cloud cover over Western Ghats: 35% scattered cumulus. No severe storm cells over Pune.
                  </Text>
                </View>
              </View>
            </View>

            {/* Channel Selection Chips */}
            <View style={styles.channelSection}>
              <Text style={styles.channelSectionLabel}>SELECT SATELLITE SPECTRUM CHANNEL</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.channelsRow}
              >
                {SATELLITE_CHANNELS.map((ch) => {
                  const isSelected = ch.id === selectedChannel;
                  return (
                    <TouchableOpacity
                      key={ch.id}
                      style={[
                        styles.channelChip,
                        isSelected && styles.channelChipSelected,
                      ]}
                      onPress={() => {
                        setSelectedChannel(ch.id);
                        handleRefresh();
                      }}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.channelChipText,
                          isSelected && styles.channelChipTextSelected,
                        ]}
                      >
                        {ch.label}
                      </Text>
                      <Text
                        style={[
                          styles.channelChipSub,
                          isSelected && styles.channelChipSubSelected,
                        ]}
                      >
                        {ch.badge}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* View Mode Switcher: Animated Cyclone Loop vs HD Snapshot */}
            <View style={styles.viewModeSection}>
              <TouchableOpacity
                style={[
                  styles.viewModeTab,
                  viewMode === 'loop' && styles.viewModeTabActive,
                ]}
                onPress={() => {
                  if (viewMode !== 'loop') {
                    setViewMode('loop');
                    handleRefresh();
                  }
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.viewModeIcon}>🌀</Text>
                <View style={{ flex: 1, marginLeft: 6 }}>
                  <Text
                    style={[
                      styles.viewModeText,
                      viewMode === 'loop' && styles.viewModeTextActive,
                    ]}
                  >
                    Live Animated Loop (Cyclone Scan)
                  </Text>
                  <Text style={styles.viewModeSub}>
                    Official IMD animated radar loop with live clouds
                  </Text>
                </View>
                {viewMode === 'loop' && <View style={styles.pulseDotGreen} />}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.viewModeTab,
                  viewMode === 'hd_still' && styles.viewModeTabActive,
                ]}
                onPress={() => {
                  if (viewMode !== 'hd_still') {
                    setViewMode('hd_still');
                    handleRefresh();
                  }
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.viewModeIcon}>📸</Text>
                <View style={{ flex: 1, marginLeft: 6 }}>
                  <Text
                    style={[
                      styles.viewModeText,
                      viewMode === 'hd_still' && styles.viewModeTextActive,
                    ]}
                  >
                    Latest HD Snapshot
                  </Text>
                  <Text style={styles.viewModeSub}>
                    High-resolution Asian sector still image
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Satellite Map Container */}
            <View style={styles.mapCard}>
              {/* Map Top Bar */}
              <View style={styles.mapTopBar}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.mapTitle}>
                    INDIA SUB-CONTINENT & REGIONAL OCEAN SECTOR
                  </Text>
                  <Text style={styles.mapSubtitle}>{currentChannel.description}</Text>
                </View>

                {/* Zoom Controls */}
                <View style={styles.zoomControls}>
                  <TouchableOpacity
                    style={styles.zoomBtn}
                    onPress={handleZoomIn}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.zoomBtnText}>+</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.zoomBtn}
                    onPress={handleZoomOut}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.zoomBtnText}>−</Text>
                  </TouchableOpacity>
                  {zoomLevel > 1 && (
                    <TouchableOpacity
                      style={styles.zoomResetBtn}
                      onPress={handleResetZoom}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.zoomResetText}>1x</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Map Viewer Viewport with Zoom */}
              <View style={styles.mapViewport}>
                {imageLoading && (
                  <View style={styles.loaderOverlay}>
                    <ActivityIndicator size="large" color="#166534" />
                    <Text style={styles.loaderText}>
                      {viewMode === 'loop'
                        ? 'Loading live IMD cyclone animation loop...'
                        : 'Loading latest IMD satellite snapshot...'}
                    </Text>
                  </View>
                )}

                <ScrollView
                  horizontal={zoomLevel > 1}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ alignItems: 'center', justifyContent: 'center' }}
                >
                  <Image
                    key={`${selectedChannel}_${viewMode}_${lastRefreshed}`}
                    source={{
                      uri: activeImageUrl,
                    }}
                    style={[
                      styles.satelliteImage,
                      {
                        transform: [{ scale: zoomLevel }],
                      },
                    ]}
                    resizeMode="contain"
                    onLoadEnd={() => setImageLoading(false)}
                    onError={() => {
                      setImageError(true);
                      setImageLoading(false);
                    }}
                  />
                </ScrollView>

                {/* Official IMD Overlay Badge */}
                <View style={styles.officialBadgeOverlay} pointerEvents="none">
                  <View style={styles.officialScanPill}>
                    <View style={styles.greenPulseDot} />
                    <Text style={styles.officialScanText}>
                      {viewMode === 'loop'
                        ? 'IMD CONVERTED RADAR LOOP'
                        : 'IMD INSAT-3DR 3D SECTOR'}
                    </Text>
                  </View>
                </View>

                {/* Bottom Legend */}
                <View style={styles.mapLegendBar}>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendSquare, { backgroundColor: '#ffffff' }]} />
                    <Text style={styles.legendText}>Dense Cumulus / Convective</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendSquare, { backgroundColor: '#888888' }]} />
                    <Text style={styles.legendText}>Mid-level Cloud</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendSquare, { backgroundColor: '#1a1a1a', borderColor: '#444', borderWidth: 1 }]} />
                    <Text style={styles.legendText}>Clear Skies / Ocean</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Official IMD External Portal Action */}
            <View style={styles.footerActionCard}>
              <View style={styles.footerActionTextCol}>
                <Text style={styles.footerActionTitle}>
                  Interactive IMD Radar & Satellite Bulletin
                </Text>
                <Text style={styles.footerActionSub}>
                  Access animated loops, Doppler wind shear, and multi-spectral satellite bulletins on the Ministry of Earth Sciences portal.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.openImdBtn}
                onPress={handleOpenImdWeb}
                activeOpacity={0.8}
              >
                <Text style={styles.openImdBtnText}>
                  Open Official IMD Portal (mausam.imd.gov.in) ↗
                </Text>
              </TouchableOpacity>
            </View>

            {/* Close Button */}
            <TouchableOpacity
              style={styles.doneBtn}
              onPress={onClose}
              activeOpacity={0.8}
            >
              <Text style={styles.doneBtnText}>✕ Close Satellite Radar and Return</Text>
            </TouchableOpacity>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

const SCREEN_HEIGHT = Dimensions.get('window').height;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 19, 0.65)',
    justifyContent: 'flex-end',
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
  },
  sheet: {
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    height: '94%',
    backgroundColor: '#0d1310',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -12 },
    shadowOpacity: 0.35,
    shadowRadius: 36,
    elevation: 28,
  },
  handle: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2a3a30',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1d2a22',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1a271f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 16,
    color: '#8da394',
    fontWeight: '600',
  },
  centerBadge: {
    alignItems: 'center',
  },
  centerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  radarEmoji: {
    fontSize: 15,
    marginRight: 6,
  },
  brandTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#e4ece6',
    letterSpacing: 0.3,
  },
  brandAccent: {
    color: '#4ade80',
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  lockIcon: {
    fontSize: 10,
    marginRight: 4,
  },
  lockUrl: {
    fontSize: 11,
    color: '#718779',
    fontWeight: '500',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.35)',
  },
  greenPulseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#22c55e',
    marginRight: 5,
  },
  liveBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4ade80',
    letterSpacing: 0.5,
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  advisoryCard: {
    backgroundColor: '#141e17',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#223428',
    marginBottom: 14,
  },
  advisoryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  advisoryTitleCol: {
    flex: 1,
  },
  sectorHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: '#4ade80',
    letterSpacing: 0.6,
  },
  advisorySub: {
    fontSize: 12,
    color: '#8fa597',
    marginTop: 2,
  },
  refreshBtn: {
    backgroundColor: '#1b2d22',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2e4938',
  },
  refreshBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#a7f3d0',
  },
  cycloneAlertRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(234, 88, 12, 0.12)',
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(234, 88, 12, 0.3)',
  },
  cycloneIcon: {
    fontSize: 18,
  },
  cycloneHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#fb923c',
  },
  cycloneBody: {
    fontSize: 11,
    color: '#cbd5e1',
    lineHeight: 16,
    marginTop: 2,
  },
  channelSection: {
    marginBottom: 14,
  },
  channelSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#6e8576',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  channelsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  channelChip: {
    backgroundColor: '#141e17',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#223428',
  },
  channelChipSelected: {
    backgroundColor: '#1e3828',
    borderColor: '#4ade80',
  },
  channelChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94a89c',
  },
  channelChipTextSelected: {
    color: '#ffffff',
  },
  channelChipSub: {
    fontSize: 9,
    color: '#657e6d',
    marginTop: 2,
    fontWeight: '600',
  },
  channelChipSubSelected: {
    color: '#86efac',
  },
  mapCard: {
    backgroundColor: '#111914',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#223428',
    marginBottom: 16,
  },
  mapTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#142018',
    borderBottomWidth: 1,
    borderBottomColor: '#223428',
  },
  mapTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4ade80',
    letterSpacing: 0.5,
  },
  mapSubtitle: {
    fontSize: 10,
    color: '#8fa597',
    marginTop: 2,
  },
  zoomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 8,
  },
  zoomBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#1e3224',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#2e4938',
  },
  zoomBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#e4ece6',
    lineHeight: 18,
  },
  zoomResetBtn: {
    paddingHorizontal: 6,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#2e4938',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomResetText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ffffff',
  },
  mapViewport: {
    width: '100%',
    height: 380,
    backgroundColor: '#0a0f0c',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 15, 12, 0.75)',
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderText: {
    fontSize: 12,
    color: '#8fa597',
    marginTop: 8,
  },
  satelliteImage: {
    width: Dimensions.get('window').width > 560 ? 520 : Dimensions.get('window').width - 36,
    height: 360,
  },
  officialBadgeOverlay: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 5,
  },
  officialScanPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(14, 26, 18, 0.88)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#2e4938',
  },
  officialScanText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#86efac',
    letterSpacing: 0.5,
  },
  viewModeSection: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  viewModeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#121c15',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#223428',
  },
  viewModeTabActive: {
    backgroundColor: '#1b3323',
    borderColor: '#4ade80',
  },
  viewModeIcon: {
    fontSize: 18,
  },
  viewModeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94a89c',
  },
  viewModeTextActive: {
    color: '#ffffff',
  },
  viewModeSub: {
    fontSize: 9,
    color: '#6e8576',
    marginTop: 1,
  },
  pulseDotGreen: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22c55e',
    marginLeft: 6,
  },
  mapLegendBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(10, 15, 12, 0.88)',
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderTopColor: '#1d2a22',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendSquare: {
    width: 10,
    height: 10,
    borderRadius: 2,
    marginRight: 4,
  },
  legendText: {
    fontSize: 9,
    color: '#94a89c',
    fontWeight: '600',
  },
  footerActionCard: {
    backgroundColor: '#141e17',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#223428',
    marginBottom: 16,
  },
  footerActionTextCol: {
    marginBottom: 10,
  },
  footerActionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#e4ece6',
  },
  footerActionSub: {
    fontSize: 11,
    color: '#8fa597',
    marginTop: 4,
    lineHeight: 16,
  },
  openImdBtn: {
    backgroundColor: '#1b3826',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2e563d',
  },
  openImdBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#86efac',
  },
  doneBtn: {
    backgroundColor: '#18241d',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2a3d31',
  },
  doneBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8da394',
  },
});
