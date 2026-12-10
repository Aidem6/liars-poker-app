/**
 * Credits for work made by others that ships with the app, opened from
 * Settings. The MIT licence asks for its notice to travel with the pictures,
 * so the full text is here (and in assets/emoji/LICENSE).
 */
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExternalLink } from '@/components/ExternalLink';
import { theme } from '@/constants/theme';
import { createStyles } from '@/hooks/useThemedStyles';
import { Emoji } from '@/components/ui/Emoji';

const SHOWCASE = ['🤥', '🦊', '🧙', '🃏', '🐸'];

const MIT_LICENSE = `MIT License

Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

export default function CreditsScreen() {
  const styles = useStyles();

  return (
    <SafeAreaView edges={['bottom']} style={styles.page}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <View style={styles.showcase} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {SHOWCASE.map((glyph) => (
              <Emoji key={glyph} glyph={glyph} size={52} />
            ))}
          </View>

          <Text style={styles.heading} accessibilityRole="header">Emoji pictures</Text>
          <Text style={styles.text}>
            The emoji pictures (avatars, reactions and ranks) are Fluent Emoji by Microsoft, shared under the MIT License. The moving reactions are Fluent Emoji Animated, under the same licence.
          </Text>
          <ExternalLink href="https://github.com/microsoft/fluentui-emoji" style={styles.link}>
            Fluent Emoji on GitHub
          </ExternalLink>
          <ExternalLink href="https://github.com/microsoft/fluentui-emoji-animated" style={styles.link}>
            Fluent Emoji Animated on GitHub
          </ExternalLink>

          <View style={styles.license}>
            <Text style={styles.licenseText} selectable>{MIT_LICENSE}</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createStyles((c, l) => ({
  page: {
    flex: 1,
    backgroundColor: c.bg,
  },
  scroll: {
    paddingHorizontal: l.g,
    paddingTop: 8,
    paddingBottom: 40,
  },
  column: {
    width: '100%',
    maxWidth: theme.maxContentWidth,
    alignSelf: 'center',
  },
  showcase: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
    marginTop: 16,
    marginBottom: 24,
  },
  heading: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
    marginBottom: 6,
  },
  text: {
    fontSize: theme.font.body,
    lineHeight: 20,
    color: c.textMuted,
  },
  link: {
    marginTop: 8,
    fontSize: theme.font.body,
    fontWeight: '600',
    color: c.text,
    textDecorationLine: 'underline',
  },
  license: {
    marginTop: 20,
    padding: 16,
    borderRadius: theme.radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.hairline,
  },
  licenseText: {
    fontSize: theme.font.small,
    lineHeight: 18,
    color: c.textMuted,
  },
}));
