import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AudioSource, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../constants/theme';
import { useTranslation } from '../i18n/TranslationContext';

interface AudioButtonProps {
  source: AudioSource;
  label?: string;
  compact?: boolean;
  tone?: 'primary' | 'inverse';
}

export function AudioButton({
  source,
  label,
  compact = false,
  tone = 'primary',
}: AudioButtonProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);

  const styles = useMemo(() => StyleSheet.create({
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: borderRadius.full,
      backgroundColor: tone === 'primary'
        ? withAlpha(colors.primary, 0.1)
        : withAlpha(colors.textInverse, 0.14),
    },
    compact: {
      width: 40,
      height: 40,
      paddingHorizontal: 0,
      paddingVertical: 0,
      justifyContent: 'center',
    },
    text: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      color: tone === 'primary' ? colors.primary : colors.textInverse,
    },
    iconWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
  }), [colors, tone]);

  const handlePress = () => {
    if (status.playing) {
      player.pause();
      return;
    }

    const start = () => {
      try {
        player.play();
      } catch {
        // Playback errors are non-fatal; the written phrase remains available.
      }
    };

    const atEnd =
      status.didJustFinish ||
      (status.duration > 0 && status.currentTime >= status.duration - 0.05);
    if (atEnd) {
      void player.seekTo(0).then(start).catch(() => {});
    } else {
      start();
    }
  };

  const accessibleLabel = status.playing
    ? t('lesson.audioPause')
    : label ?? t('lesson.audioPlay');
  const color = tone === 'primary' ? colors.primary : colors.textInverse;

  return (
    <Pressable
      onPress={handlePress}
      style={[styles.button, compact && styles.compact]}
      accessibilityRole="button"
      accessibilityLabel={accessibleLabel}
    >
      <View style={styles.iconWrap}>
        <Ionicons
          name={status.playing ? 'pause' : 'volume-high'}
          size={compact ? 22 : 16}
          color={color}
        />
      </View>
      {!compact && (
        <Text style={styles.text}>
          {status.playing ? t('lesson.audioPlaying') : label ?? t('lesson.audioPlay')}
        </Text>
      )}
    </Pressable>
  );
}
