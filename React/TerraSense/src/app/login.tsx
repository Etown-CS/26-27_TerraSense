import { Alert, StyleSheet } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useState } from 'react';

import {auth, db} from '@/lib/firebase';
import { signInWithEmailAndPassword } from 'firebase/auth';

import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import LoginField from '@/components/ui/LoginField';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import Button from '@/components/ui/button';

export default function Login() {
        const router = useRouter();
        const [username, setUsername] = useState("");
        const [password, setPassword] = useState("");
        const [showPassword, setShowPassword] = useState(false);
        const toggleShowPassword = () => {setShowPassword(current => !current);};

        const authenticate = async (username: string, password: string) => {
          try {
            const userCredentials = await signInWithEmailAndPassword(auth, username, password);
            const user = userCredentials.user;
            return user.uid;
          } catch (error) {
                console.error("Login error: ", error);
                return null;
            }
        }

        const handleLogin = async () => {
          if(!username || !password) {
            Alert.alert('Error', 'Please fill in all fields to login.')
            return;
          }

          const result = await authenticate(username, password);
          if(result) {
            setUsername('');
            setPassword('');
            router.push('/dashboard');
          } else {
            Alert.alert('Login failed', 'Invalid email or password. Please try again.');
          }
        }

    return (
        <ThemedView style={styles.container}>
         <SafeAreaView style={styles.safeArea}>
            <ThemedView style={styles.heroSection}>
        
            <ThemedText type="title" style={styles.title}>Login</ThemedText>
            <LoginField
                value={username}
                text="Enter Username"
                onChangeText={setUsername}
            />
            <LoginField
                value={password}
                text="Enter Password"
                onChangeText={setPassword}
                passwordVisibility={{
                    visible: showPassword,
                    toggle: toggleShowPassword,
                }}
            />

            <Button title='Login' onPress={handleLogin} />

            <ThemedView style={styles.accountPrompt}>
              <ThemedText type="small" style={styles.accountText}>Don't have an account?</ThemedText>
                <Link href="/signup" asChild>
                  <ThemedText type="linkPrimary">Sign up here!</ThemedText>
                </Link>
            </ThemedView>
            
            </ThemedView>
         </SafeAreaView>
        </ThemedView>
    );

}

const styles = StyleSheet.create({
container: {
    flex: 1,
    justifyContent: 'center',
    flexDirection: 'row',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.three,
    maxWidth: MaxContentWidth,
  },
  heroSection: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: 200,
    gap: Spacing.four,
  },
  code: {
    textTransform: 'uppercase',
  },
  stepContainer: {
    gap: Spacing.three,
    alignSelf: 'stretch',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    borderRadius: Spacing.four,
  },
  title: {
    textAlign: 'center',
    paddingBottom: Spacing.five,
  },
  accountText: {
    textAlign: 'center',
  },
  accountPrompt: {
    alignItems: 'center',
  },

});