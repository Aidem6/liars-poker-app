import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from './lib/ThemeContext';

export default function PrivacyPolicy() {
  const router = useRouter();
  const { colors } = useTheme();

  const handleBack = () => {
    router.back();
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={handleBack} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Privacy Policy</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[styles.lastUpdated, { color: colors.border }]}>
          Last updated: December 2026
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>1. The short version</Text>
        <Text style={[styles.paragraph, { color: colors.text }]}>
          Liar's Poker has no accounts, no ads and no tracking. To play, you pick a name and a picture. We keep what is needed to run games, keep them fair and fix problems, and we never sell it.
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>2. What we collect</Text>
        <Text style={[styles.paragraph, { color: colors.text }]}>
          We collect the following:{'\n\n'}
          • <Text style={styles.bold}>Your name and picture:</Text> the name and emoji picture you choose. Other players at your table see them, and our game server keeps them with your player ID.{'\n\n'}
          • <Text style={styles.bold}>A player ID:</Text> a random code made on your device the first time you play. It links your games together and is not tied to your real identity.{'\n\n'}
          • <Text style={styles.bold}>Game activity:</Text> what happens in games you play, such as bets, checks, results and times. We use it to run games, show statistics and understand how the game is played.{'\n\n'}
          • <Text style={styles.bold}>Reports:</Text> if you report a player, we keep your player ID, their player ID and name, the table, the reason and any note you add. Names refused by our name filter are kept so we can review them.{'\n\n'}
          • <Text style={styles.bold}>Feedback and bug reports:</Text> only when you send them: your message, the screen you were on and the app version, plus an email address, screenshot or debug log if you choose to add them.{'\n\n'}
          • <Text style={styles.bold}>Error reports:</Text> when something goes wrong, the app sends the error, your device's system and version, the app version and the state of your connection, including your player ID and table code.
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>3. What stays on your device</Text>
        <Text style={[styles.paragraph, { color: colors.text }]}>
          Your settings, the players you block and your personal statistics are saved only on your device. Deleting the app deletes them.{'\n\n'}The camera is used only to scan a table's QR code. Pictures are not saved or sent anywhere.
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>4. What we don't do</Text>
        <Text style={[styles.paragraph, { color: colors.text }]}>
          • No ads and no in-app purchases{'\n'}• No tracking across other apps or websites{'\n'}• No analytics or advertising companies{'\n'}• No location, contacts or photos{'\n'}• We never sell your information
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>5. Where it is kept</Text>
        <Text style={[styles.paragraph, { color: colors.text }]}>
          Game data is kept on our own game server. Feedback, bug reports and error reports are kept in our own database. Connections to both are encrypted.
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>6. How long we keep it</Text>
        <Text style={[styles.paragraph, { color: colors.text }]}>
          Game activity is kept so statistics stay correct and we can deal with abuse. Feedback and reports are kept until they are handled, and may then be kept as a record. We delete data on request (see below).
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>7. Your choices</Text>
        <Text style={[styles.paragraph, { color: colors.text }]}>
          • Change your name and picture at any time{'\n'}• Block players so you don't see their reactions{'\n'}• Ask us to show or delete what we hold about you: send a message with Send feedback in the app and include your player name{'\n'}• Delete the app to remove everything stored on your device
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>8. Children</Text>
        <Text style={[styles.paragraph, { color: colors.text }]}>
          The app doesn't ask for anyone's age or contact details. If you think a child has sent us personal information, for example in feedback, contact us and we will delete it.
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>9. Changes to this policy</Text>
        <Text style={[styles.paragraph, { color: colors.text }]}>
          When this policy changes, we update this page and the date at the top.
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>10. Contact</Text>
        <Text style={[styles.paragraph, { color: colors.text }]}>
          Questions about this policy or your data? Use Send feedback in the app.
        </Text>

        <View style={styles.bottomPadding} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  placeholder: {
    width: 32,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  lastUpdated: {
    fontSize: 14,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 20,
    marginBottom: 12,
  },
  paragraph: {
    fontSize: 15,
    lineHeight: 24,
  },
  bold: {
    fontWeight: '600',
  },
  bottomPadding: {
    height: 40,
  },
});
