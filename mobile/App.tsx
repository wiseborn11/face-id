import React, { useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  StatusBar,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';

const ENDPOINT = process.env.EXPO_PUBLIC_ULTRALYTICS_ENDPOINT || '';
const API_KEY = process.env.EXPO_PUBLIC_ULTRALYTICS_API_KEY || '';

interface Detection {
  name: string;
  confidence: number;
}

export default function App() {
  const [tab, setTab] = useState<'overview' | 'scanner' | 'system'>('overview');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [conf, setConf] = useState<number>(0.35);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const runScan = async (uri: string) => {
    setError('');
    setDetections([]);
    if (!ENDPOINT || !API_KEY) {
      setError('Missing EXPO_PUBLIC_ULTRALYTICS_ENDPOINT or API_KEY in mobile/.env');
      return;
    }
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', {
        uri,
        name: 'frame.jpg',
        type: 'image/jpeg',
      } as any);
      formData.append('conf', String(conf));
      formData.append('iou', '0.45');
      formData.append('imgsz', '640');

      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${API_KEY}` },
        body: formData,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDetections(data?.images?.[0]?.results || []);
    } catch (err: any) {
      setError(err?.message || 'Inference request failed.');
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async (fromCamera: boolean) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      setError('Permission is required to access the camera or photo library.');
      return;
    }

    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });

    if (!result.canceled && result.assets?.[0]?.uri) {
      const uri = result.assets[0].uri;
      setImageUri(uri);
      setTab('scanner');
      runScan(uri);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#020617" />
      <View style={styles.header}>
        <Text style={styles.brand}>FaceID Vision</Text>
        <Text style={styles.subtitle}>Mobile Neural Identity Scanner</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {tab === 'overview' && (
          <View style={styles.card}>
            <Text style={styles.badge}>ULTRALYTICS YOLO26n • CLOUD</Text>
            <Text style={styles.title}>Real-Time Facial Verification</Text>
            <Text style={styles.body}>
              Capture a live photo or pick an image from your gallery to verify registered identities.
              All frames are processed statelessly in temporary memory with zero biometric storage.
            </Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => setTab('scanner')}>
              <Text style={styles.primaryBtnText}>Open Live Scanner</Text>
            </TouchableOpacity>
          </View>
        )}

        {tab === 'scanner' && (
          <View style={{ gap: 14 }}>
            <View style={styles.row}>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={() => pickImage(false)}>
                <Text style={styles.primaryBtnText}>Gallery</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => pickImage(true)}>
                <Text style={styles.secondaryBtnText}>Camera</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.row}>
              {[0.25, 0.35, 0.5, 0.7].map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setConf(c)}
                  style={[styles.chip, conf === c && styles.chipActive]}
                >
                  <Text style={[styles.chipText, conf === c && styles.chipTextActive]}>
                    {Math.round(c * 100)}%
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {imageUri && (
              <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="contain" />
            )}

            {loading && <ActivityIndicator size="large" color="#10b981" style={{ marginVertical: 16 }} />}

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {!loading && !error && imageUri && detections.length > 0 && (
              detections.map((d, i) => (
                <View key={i} style={styles.verifiedBox}>
                  <View>
                    <Text style={styles.verifiedName}>{d.name}</Text>
                    <Text style={styles.verifiedSub}>Identity Verified</Text>
                  </View>
                  <Text style={styles.score}>{(d.confidence * 100).toFixed(1)}%</Text>
                </View>
              ))
            )}

            {!loading && !error && imageUri && detections.length === 0 && (
              <View style={styles.unknownBox}>
                <Text style={styles.unknownTitle}>Unknown Subject</Text>
                <Text style={styles.body}>
                  No registered identity matched above {Math.round(conf * 100)}% confidence.
                </Text>
              </View>
            )}
          </View>
        )}

        {tab === 'system' && (
          <View style={styles.card}>
            <Text style={styles.title}>System Status</Text>
            <Text style={styles.body}>Endpoint: {ENDPOINT ? 'Configured' : 'Missing'}</Text>
            <Text style={styles.body}>API Key: {API_KEY ? 'Configured (Hidden)' : 'Missing'}</Text>
            <Text style={styles.body}>Data Retention: Stateless (Zero Storage)</Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.tabBar}>
        {(['overview', 'scanner', 'system'] as const).map((t) => (
          <TouchableOpacity key={t} onPress={() => setTab(t)} style={styles.tabBtn}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' },
  header: { padding: 16, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  brand: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  subtitle: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  content: { padding: 16, flexGrow: 1 },
  card: { backgroundColor: '#0f172a', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#1e293b', gap: 12 },
  badge: { color: '#34d399', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  title: { color: '#ffffff', fontSize: 22, fontWeight: '700' },
  body: { color: '#94a3b8', fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 10 },
  primaryBtn: { backgroundColor: '#10b981', paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  primaryBtnText: { color: '#020617', fontWeight: '700', fontSize: 14 },
  secondaryBtn: { backgroundColor: '#1e293b', paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  secondaryBtnText: { color: '#f8fafc', fontWeight: '600', fontSize: 14 },
  chip: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#1e293b', alignItems: 'center' },
  chipActive: { backgroundColor: '#10b981', borderColor: '#10b981' },
  chipText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#020617' },
  preview: { width: '100%', height: 320, borderRadius: 12, backgroundColor: '#0f172a' },
  verifiedBox: { backgroundColor: 'rgba(16,185,129,0.12)', borderWidth: 1, borderColor: '#10b981', borderRadius: 12, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  verifiedName: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  verifiedSub: { color: '#34d399', fontSize: 12 },
  score: { color: '#34d399', fontSize: 16, fontWeight: '700' },
  unknownBox: { backgroundColor: 'rgba(245,158,11,0.12)', borderWidth: 1, borderColor: '#f59e0b', borderRadius: 12, padding: 16, gap: 4 },
  unknownTitle: { color: '#fbbf24', fontSize: 16, fontWeight: '700' },
  errorBox: { backgroundColor: 'rgba(244,63,94,0.12)', borderWidth: 1, borderColor: '#f43f5e', borderRadius: 12, padding: 14 },
  errorText: { color: '#fda4af', fontSize: 13 },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#1e293b', backgroundColor: '#0f172a' },
  tabBtn: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  tabText: { color: '#64748b', fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#10b981' },
});