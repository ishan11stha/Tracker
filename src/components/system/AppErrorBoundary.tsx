import React from 'react';
import {
  Appearance,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AlertTriangle, RotateCcw } from 'lucide-react-native';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
}

/**
 * Prevents an unexpected render error from turning the whole application into
 * a blank screen. Individual records remain in SQLite; reloading the UI is
 * enough to recover in most cases.
 */
export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Keep diagnostics local to the device console; never log user records.
    console.error('VAULT render error:', error.message, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ error: null });
  };

  render(): React.ReactNode {
    if (!this.state.error) {
      return this.props.children;
    }

    const dark = Appearance.getColorScheme() === 'dark';
    const ink = dark ? '#F4F2EA' : '#2B2F2C';
    const body = dark ? '#A8ADA3' : '#454842';

    return (
      <View
        style={[
          styles.container,
          { backgroundColor: dark ? '#0E0F12' : '#F5F3EE' },
        ]}
      >
        <View
          style={[
            styles.iconBadge,
            { backgroundColor: dark ? '#2A1D1B' : '#F3E9E7' },
          ]}
        >
          <AlertTriangle size={28} color={dark ? '#EB6F6A' : '#BD342D'} />
        </View>
        <Text style={[styles.title, { color: ink }]}>Something went wrong</Text>
        <Text style={[styles.message, { color: body }]}>
          VAULT could not draw this screen. Your saved records remain on this
          device. Try loading the interface again.
        </Text>
        <TouchableOpacity
          onPress={this.handleRetry}
          style={[
            styles.retryButton,
            { backgroundColor: dark ? '#F4F2EA' : '#2B2F2C' },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Reload VAULT"
        >
          <RotateCcw size={16} color={dark ? '#0E0F12' : '#FFFFFF'} />
          <Text style={[styles.retryText, { color: dark ? '#0E0F12' : '#FFFFFF' }]}>
            Reload VAULT
          </Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: '#F5F3EE',
  },
  iconBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3E9E7',
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    color: '#2B2F2C',
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    color: '#454842',
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 380,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 22,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#2B2F2C',
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
