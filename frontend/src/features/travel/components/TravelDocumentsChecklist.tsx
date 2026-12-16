import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  Platform,
  Image,
  ScrollView,
} from 'react-native';
import { useToast } from '../../../shared/components/Toast';
import { typography, colors, radii, spacing } from '../../../shared/theme/tokens';
import { useTravelStore, AttachedChecklistDoc } from '../travel.store';

const CHECKLIST_ITEMS = [
  'Passport',
  'Visa / entry rules',
  'Travel insurance',
  'Photograph',
  'Itinerary',
  'Supporting documents',
];

export const TravelDocumentsChecklist: React.FC = () => {
  const {
    documents,
    attachedDocs,
    checklistMembers: members,
    activeChecklistMember: activeMember,
    upsertAttachedDoc,
    addChecklistMember,
    setActiveChecklistMember: setActiveMember,
  } = useTravelStore();
  const { showToast } = useToast();

  const [previewDoc, setPreviewDoc] = useState<AttachedChecklistDoc | null>(null);

  // Add Member modal state
  const [isAddMemberVisible, setIsAddMemberVisible] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');

  // Check if an item is attached (either via persisted store attachments or backend documents)
  const getAttachedDocInfo = (person: string, kind: string): AttachedChecklistDoc | null => {
    // 1. Check persisted attachments
    const local = attachedDocs.find(
      (d) => d.person.toLowerCase() === person.toLowerCase() && d.kind === kind
    );
    if (local) return local;

    // 2. Check backend documents (e.g. Passport, Visa, Insurance)
    const backendDoc = documents.find((doc) => {
      const matchPerson = doc.familyMember.toLowerCase() === person.toLowerCase();
      if (!matchPerson) return false;

      if (kind === 'Passport' && doc.docType === 'passport') return true;
      if (kind === 'Visa / entry rules' && doc.docType === 'visa') return true;
      if (kind === 'Travel insurance' && doc.docType === 'insurance') return true;
      return false;
    });

    if (backendDoc) {
      return {
        person,
        kind,
        file: backendDoc.docNumberMasked
          ? `${backendDoc.docTitle} (${backendDoc.docNumberMasked})`
          : backendDoc.docTitle,
        date: backendDoc.expiryDate || '',
        docNumberMasked: backendDoc.docNumberMasked,
        expiryDate: backendDoc.expiryDate,
        notes: backendDoc.notes,
      };
    }

    return null;
  };

  const triggerFileUpload = (kind: string) => {
    // In web, trigger file input if available
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const fileInput = document.getElementById('n69-travel-file') as HTMLInputElement | null;
      if (fileInput) {
        fileInput.onchange = (e: any) => {
          const file = e.target?.files?.[0];
          if (file) {
            const saveWithUri = (uri: string) => {
              const newDoc: AttachedChecklistDoc = {
                person: activeMember,
                kind,
                file: file.name,
                date: new Date().toISOString().split('T')[0],
                uri,
                mimeType: file.type || '',
              };
              upsertAttachedDoc(newDoc);
              if (previewDoc && previewDoc.kind === kind && previewDoc.person === activeMember) {
                setPreviewDoc(newDoc);
              }
              showToast(`${kind} uploaded · tap to view`, 'success');
            };

            if (typeof FileReader !== 'undefined') {
              const reader = new FileReader();
              reader.onload = () => {
                const dataUrl = typeof reader.result === 'string' ? reader.result : URL.createObjectURL(file);
                saveWithUri(dataUrl);
              };
              reader.onerror = () => {
                saveWithUri(URL.createObjectURL(file));
              };
              reader.readAsDataURL(file);
            } else {
              saveWithUri(URL.createObjectURL(file));
            }
          }
          e.target.value = '';
        };
        fileInput.click();
        return;
      }
    }

    // Default simulation
    const simulatedFileName = `${activeMember}_${kind.replace(/[^a-zA-Z0-9]/g, '_')}_scan.pdf`;
    const newDoc: AttachedChecklistDoc = {
      person: activeMember,
      kind,
      file: simulatedFileName,
      date: new Date().toISOString().split('T')[0],
    };
    upsertAttachedDoc(newDoc);
    showToast(`${kind} indexed · tap to view`, 'success');
  };

  const handleItemPress = (kind: string) => {
    const existingDoc = getAttachedDocInfo(activeMember, kind);

    if (existingDoc) {
      setPreviewDoc(existingDoc);
      return;
    }

    triggerFileUpload(kind);
  };

  const handleAddMember = () => {
    const trimmed = newMemberName.trim();
    if (!trimmed) {
      showToast('Please enter a member name', 'warning');
      return;
    }

    if (members.some((m) => m.name.toLowerCase() === trimmed.toLowerCase())) {
      showToast('Member already exists', 'info');
      setActiveMember(trimmed);
      setIsAddMemberVisible(false);
      setNewMemberName('');
      return;
    }

    const icons = ['❀', '♧', '★', '◇', '✿'];
    const assignedIcon = icons[members.length % icons.length];

    addChecklistMember({ name: trimmed, icon: assignedIcon });
    setIsAddMemberVisible(false);
    setNewMemberName('');
    showToast(`Added ${trimmed} to family travel documents`, 'success');
  };

  return (
    <View style={styles.container}>
      {/* 1. Documents Section Title (Exact match to index.html .n69-section-title) */}
      <Text style={styles.sectionTitle}>Documents</Text>

      {/* 2. People Tiles Grid (Exact match to index.html .n69-people-tiles) */}
      <View style={styles.peopleTiles}>
        {members.map((member) => {
          const isSelected = member.name === activeMember;
          return (
            <TouchableOpacity
              key={member.name}
              style={[styles.personTile, isSelected && styles.personTileSelected]}
              onPress={() => setActiveMember(member.name)}
              activeOpacity={0.7}
            >
              <Text style={[styles.personIcon, isSelected && styles.personIconSelected]}>
                {member.icon}
              </Text>
              <Text
                style={[styles.personName, isSelected && styles.personNameSelected]}
                numberOfLines={1}
              >
                {member.name}
              </Text>
            </TouchableOpacity>
          );
        })}

        {/* Add Member Tile */}
        <TouchableOpacity
          style={styles.personTile}
          onPress={() => setIsAddMemberVisible(true)}
          activeOpacity={0.7}
        >
          <Text style={styles.personIcon}>＋</Text>
          <Text style={styles.personName} numberOfLines={1}>
            Add member
          </Text>
        </TouchableOpacity>
      </View>

      {/* 3. Member Checklist Section Title */}
      <Text style={styles.sectionTitle}>{activeMember} · Checklist</Text>

      {/* 4. Checklist Items (Exact match to index.html .n69-checklist) */}
      <View style={styles.checklist}>
        {CHECKLIST_ITEMS.map((item, index) => {
          const attachedDoc = getAttachedDocInfo(activeMember, item);
          const attachedFile = attachedDoc?.file || null;
          const isAttached = !!attachedFile;

          return (
            <TouchableOpacity
              key={index}
              style={styles.checklistItem}
              onPress={() => handleItemPress(item)}
              activeOpacity={0.65}
            >
              {/* Checkmark circle */}
              <View
                style={[
                  styles.checkMarkCircle,
                  isAttached && styles.checkMarkCircleAttached,
                ]}
              >
                <Text
                  style={[
                    styles.checkMarkIcon,
                    isAttached && styles.checkMarkIconAttached,
                  ]}
                >
                  {isAttached ? '✓' : '＋'}
                </Text>
              </View>

              {/* Title & Subtitle */}
              <View style={styles.checkItemCopy}>
                <Text style={styles.checkItemTitle}>{item}</Text>
                <Text
                  style={[
                    styles.checkItemSub,
                    isAttached && styles.checkItemSubAttached,
                  ]}
                >
                  {isAttached ? attachedFile : 'Not uploaded in this demo'}
                </Text>
              </View>

              {/* Right document icon: ▤ */}
              <Text style={styles.docGlyph}>▤</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Hidden file input for web */}
      {Platform.OS === 'web' && (
        <input
          id="n69-travel-file"
          type="file"
          accept="image/*,.pdf"
          style={{ display: 'none' }}
        />
      )}

      {/* Document Preview Modal (with ✕ Close Button) */}
      <Modal
        visible={Boolean(previewDoc)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewDoc(null)}
      >
        <View style={styles.previewOverlay}>
          <View style={styles.previewCard}>
            {/* Header Bar with ✕ Close Button */}
            <View style={styles.previewHeader}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.previewTitle}>
                  {previewDoc?.kind} · {previewDoc?.person}
                </Text>
                <Text style={styles.previewSubtitle} numberOfLines={1}>
                  {previewDoc?.file}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.previewCloseBtn}
                onPress={() => setPreviewDoc(null)}
                activeOpacity={0.7}
                accessibilityLabel="Close document preview"
              >
                <Text style={styles.previewCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Preview Content */}
            <ScrollView
              style={styles.previewBody}
              contentContainerStyle={styles.previewBodyContent}
            >
              {previewDoc?.uri &&
              (previewDoc.mimeType?.startsWith('image/') ||
                /\.(png|jpe?g|gif|webp)$/i.test(previewDoc.file)) ? (
                <Image
                  source={{ uri: previewDoc.uri }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
              ) : previewDoc?.uri &&
                Platform.OS === 'web' &&
                (previewDoc.mimeType === 'application/pdf' ||
                  /\.pdf$/i.test(previewDoc.file)) ? (
                <View style={styles.previewPdfWrapper}>
                  <iframe
                    src={previewDoc.uri}
                    title={previewDoc.file}
                    style={{
                      width: '100%',
                      height: '460px',
                      border: 'none',
                      borderRadius: 10,
                    }}
                  />
                </View>
              ) : (
                <View style={styles.previewInfoBox}>
                  <Text style={styles.previewInfoIcon}>📄</Text>
                  <Text style={styles.previewInfoTitle}>{previewDoc?.file}</Text>
                  {previewDoc?.docNumberMasked ? (
                    <Text style={styles.previewInfoMeta}>
                      Document No: {previewDoc.docNumberMasked}
                    </Text>
                  ) : null}
                  {previewDoc?.expiryDate ? (
                    <Text style={styles.previewInfoMeta}>
                      Expiry / Date: {previewDoc.expiryDate}
                    </Text>
                  ) : null}
                  {previewDoc?.notes ? (
                    <Text style={styles.previewInfoNotes}>{previewDoc.notes}</Text>
                  ) : (
                    <Text style={styles.previewInfoNotes}>
                      Indexed document ready. Upload a PDF or photo to preview it directly here.
                    </Text>
                  )}
                </View>
              )}
            </ScrollView>

            {/* Footer Actions */}
            <View style={styles.previewFooter}>
              <TouchableOpacity
                style={styles.previewReplaceBtn}
                onPress={() => {
                  if (previewDoc) {
                    triggerFileUpload(previewDoc.kind);
                  }
                }}
                activeOpacity={0.75}
              >
                <Text style={styles.previewReplaceText}>Replace File</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.previewDoneBtn}
                onPress={() => setPreviewDoc(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.previewDoneText}>✕ Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Member Modal (Matches index.html sheet('Add family member')) */}
      <Modal
        visible={isAddMemberVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsAddMemberVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add family member</Text>
            <Text style={styles.modalLabel}>Name</Text>
            <TextInput
              style={styles.modalInput}
              value={newMemberName}
              onChangeText={setNewMemberName}
              placeholder="Actual name (e.g. Sulbha, Girish)"
              placeholderTextColor="#9aaba0"
              autoFocus
            />

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => {
                  setIsAddMemberVisible(false);
                  setNewMemberName('');
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSaveBtn}
                onPress={handleAddMember}
              >
                <Text style={styles.modalSaveText}>Add person</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 2,
    paddingBottom: 40,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#28362c',
    marginBottom: 12,
    marginTop: 6,
    letterSpacing: -0.3,
  },
  // 4-column People Tiles matching .n69-people-tiles
  peopleTiles: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 24,
  },
  personTile: {
    flex: 1,
    backgroundColor: '#f0f1ee', // exact background from index.html
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 76,
  },
  personTileSelected: {
    backgroundColor: '#dce9dd', // exact green selected background from index.html
  },
  personIcon: {
    fontSize: 22,
    color: '#58715f',
    marginBottom: 6,
  },
  personIconSelected: {
    color: '#284633',
  },
  personName: {
    fontSize: 11,
    color: '#58715f',
    fontWeight: '500',
    textAlign: 'center',
  },
  personNameSelected: {
    color: '#284633',
    fontWeight: '700',
  },
  // Checklist matching .n69-checklist
  checklist: {
    marginBottom: 20,
  },
  checklistItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e9ebe5', // exact border from index.html
    gap: 14,
  },
  checkMarkCircle: {
    width: 33,
    height: 33,
    borderRadius: 16.5,
    backgroundColor: '#e3ede3', // exact background from .n69-check-mark
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMarkCircleAttached: {
    backgroundColor: '#dce9dd',
  },
  checkMarkIcon: {
    fontSize: 16,
    color: '#799785', // exact color from .n69-check-mark
    fontWeight: '700',
  },
  checkMarkIconAttached: {
    color: '#385e43',
    fontWeight: '800',
  },
  checkItemCopy: {
    flex: 1,
  },
  checkItemTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#28362c',
    lineHeight: 18,
  },
  checkItemSub: {
    fontSize: 10,
    color: '#9aaba0', // exact color from index.html
    marginTop: 4,
    lineHeight: 14,
  },
  checkItemSubAttached: {
    color: '#496c53',
    fontWeight: '500',
  },
  docGlyph: {
    fontSize: 16,
    color: '#63816e',
    letterSpacing: -1,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#28362c',
    marginBottom: 16,
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6c8474',
    marginBottom: 6,
  },
  modalInput: {
    backgroundColor: '#f7faf8',
    borderWidth: 1,
    borderColor: '#dbe5db',
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: '#28362c',
    marginBottom: 16,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#dce6dc',
  },
  modalCancelText: {
    fontSize: 13,
    color: '#556b5a',
    fontWeight: '600',
  },
  modalSaveBtn: {
    backgroundColor: '#47624f',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 12,
  },
  modalSaveText: {
    fontSize: 13,
    color: '#ffffff',
    fontWeight: '700',
  },
  previewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 30, 24, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  previewCard: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '88%',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#dce6dc',
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e6eee7',
    backgroundColor: '#f7faf7',
  },
  previewTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1f3024',
  },
  previewSubtitle: {
    fontSize: 12,
    color: '#5a7260',
    marginTop: 2,
  },
  previewCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#e8f0e9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCloseText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#254230',
  },
  previewBody: {
    maxHeight: 500,
  },
  previewBodyContent: {
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: '100%',
    height: 440,
    borderRadius: 10,
    backgroundColor: '#f4f7f4',
  },
  previewPdfWrapper: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#f4f7f4',
  },
  previewInfoBox: {
    width: '100%',
    backgroundColor: '#f7faf8',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#dce6dc',
  },
  previewInfoIcon: {
    fontSize: 36,
    marginBottom: 10,
  },
  previewInfoTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#223326',
    marginBottom: 6,
    textAlign: 'center',
  },
  previewInfoMeta: {
    fontSize: 13,
    color: '#47624f',
    marginBottom: 4,
    fontWeight: '600',
  },
  previewInfoNotes: {
    fontSize: 13,
    color: '#6b7e71',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  previewFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e6eee7',
    backgroundColor: '#f7faf7',
  },
  previewReplaceBtn: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cfe0d2',
    backgroundColor: '#ffffff',
  },
  previewReplaceText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#254230',
  },
  previewDoneBtn: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#254230',
  },
  previewDoneText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
});
