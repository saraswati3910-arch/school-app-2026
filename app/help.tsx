import { useRouter } from "expo-router";
import Constants from "expo-constants";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, schoolStyles } from "@/components/school-ui";

const guides = [
  { title: "मिति कसरी लेख्ने", text: "यस app मा B.S. मिति प्रयोग हुन्छ। Attendance र जन्ममिति YYYY-MM-DD ढाँचामा लेख्नुहोस्, जस्तै 2083-05-14। Monthly report का लागि YYYY-MM लेख्नुहोस्।" },
  { title: "Gmail र भूमिका", text: "Admin ले Teachers मा शिक्षकको Gmail थपेर Viewer वा Attendance teacher छान्नुहुन्छ। Viewer ले हेर्न मात्र पाउँछ; Attendance teacher ले Routine मा Period 1 मा आफ्नो नाम भएको class को attendance मात्र राख्न पाउँछ।" },
  { title: "Sync", text: "Internet र invited Gmail login भए update पछि app ले cloud sync गर्छ। अर्को mobile मा app खोल्दा वा foreground मा आउँदा नयाँ data तानिन्छ। तुरुन्त मिलाउन Home को Sync now थिच्नुहोस्।" },
  { title: "Notice", text: "Admin ले School notices बाट सूचना पठाउन सक्छ। App खुलेको बेला banner देखिन्छ; installed app मा notification permission दिए phone notification पनि आउँछ।" },
  { title: "Backup र restore", text: "Admin ले Data safety बाट Cloud backup वा offline JSON file बनाउन सक्छ। Cloud register परिवर्तन हुँदा २४ घण्टामा पहिलो save अघि automatic safety backup पनि बन्छ। Restore गर्दा हालको Cloud register पहिले सुरक्षित गरिन्छ। Backup मा विद्यार्थी र अभिभावकका विवरण छन्; सार्वजनिक रूपमा नपठाउनुहोस्।" },
  { title: "शिक्षक बिदा अनुरोध", text: "शिक्षकले Teacher leave बाट बिदा मिति र कारण पठाउन सक्छन्। Admin ले स्वीकृत वा अस्वीकृत गर्छ। स्वीकृत भएपछि Proxy मा सम्बन्धित दिनका Period हरू छुट्टै मिलाउनुपर्छ।" },
  { title: "नयाँ शैक्षिक वर्ष", text: "Admin ले Academic year बाट active Class 1–9 लाई अगाडिको class मा बढाउन सक्छ। Class 10 का विद्यार्थी graduated history मा राखिन्छन्। Promotion अघि backup लिनुहोस्।" },
];

export default function HelpScreen() {
  const router = useRouter();
  return <ScreenContainer><ScrollView contentContainerStyle={schoolStyles.formContent}>
    <View style={styles.header}><AppButton compact icon="arrow-back" label="Back" onPress={() => router.back()} variant="secondary" /><Text style={schoolStyles.pageTitle}>प्रयोग सहायता</Text><Text style={schoolStyles.pageSubtitle}>School register चलाउनका लागि छोटो नेपाली मार्गदर्शन।</Text></View>
    <View style={schoolStyles.card}>
      <Text style={styles.title}>App version</Text>
      <Text style={styles.text}>Version {Constants.expoConfig?.version ?? "1.1.0"} · Android APK. New releases are installed over the previous version using the same app signing key. School records remain in the shared Cloud register.</Text>
    </View>
    {guides.map((guide) => <View key={guide.title} style={schoolStyles.card}><Text style={styles.title}>{guide.title}</Text><Text style={styles.text}>{guide.text}</Text></View>)}
  </ScrollView></ScreenContainer>;
}

const styles = StyleSheet.create({
  header: { gap: 8, marginBottom: 8 },
  title: { color: "#102A43", fontSize: 16, fontWeight: "800", lineHeight: 22 },
  text: { color: "#486581", fontSize: 13, lineHeight: 20, marginTop: 5 },
});
