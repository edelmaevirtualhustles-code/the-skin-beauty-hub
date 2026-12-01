import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

export type InteractionState = { pressed: boolean; hovered?: boolean; focused?: boolean };

type Props = Omit<PressableProps, 'style'> & { styleFor: (state: InteractionState) => StyleProp<ViewStyle> };

/**
 * A Pressable for use inside <Link asChild>. Link merges its props into its
 * direct child, which drops a function style, so the style function lives
 * here instead.
 */
export function LinkPressable({ styleFor, ...rest }: Props) {
  return <Pressable accessibilityRole="link" {...rest} style={(state) => styleFor(state as InteractionState)} />;
}
