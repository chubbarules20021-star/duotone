import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState, useRef, useEffect } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  Keyboard,
  Linking,
} from 'react-native';
import { ENDERECO_DA_PRIVACIDADE, ROTULOS } from '../lib/rotulosDasDefinicoes';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Input } from '../components/Input';
import { SeletorDeTexto } from '../components/SeletorDeTexto';
import { RecuperarPassword } from '../components/RecuperarPassword';
import { useAuth } from '../state/auth';
import { hapticImpact, hapticNotification, hapticSelection } from '../lib/haptics';
import { colors, radii, spacing, type } from '../theme';

export function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const signIn = useAuth((s) => s.signIn);
  const signUp = useAuth((s) => s.signUp);

  const [mode, setMode] = useState(0); // 0 = sign in, 1 = sign up
  const [username, setUsername] = useState('');
  const [identifier, setIdentifier] = useState(''); // login: email OU username
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // O "Forgot password?" (22/11): a recuperação por código no lugar do formulário.
  const [aRecuperar, setARecuperar] = useState(false);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;

  // O KeyboardAvoidingView encolhe a área de scroll mas não desloca o
  // conteúdo — o botão de login ficava tapado pelo teclado. Ao abrir o
  // teclado, fazemos scroll até ao fim para o formulário inteiro (botão
  // incluído) ficar visível. 'keyboardWillShow' anima em sincronia com o
  // teclado no iOS; noutras plataformas só existe o 'Did'.
  const scrollRef = useRef<ScrollView>(null);
  // O "next" do teclado passa ao campo seguinte, e o "go" da password entra
  // (28/11, B6 da análise do iPhone: o return não fazia nada).
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  useEffect(() => {
    const evt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const sub = Keyboard.addListener(evt, () => {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    // Fade-in animation for inputs
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const triggerShake = () => {
    hapticImpact();
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 12, duration: 40, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -12, duration: 40, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 40, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 40, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]).start();
  };

  const submit = async () => {
    setError(null);
    setInfo(null);
    if (mode === 0) {
      if (!identifier.trim() || !password) {
        setError('Enter your email or username, and your password.');
        triggerShake();
        return;
      }
    } else if (!email.trim() || !password || !username.trim()) {
      setError('Enter a username, an email and a password.');
      triggerShake();
      return;
    }
    setLoading(true);
    try {
      if (mode === 0) {
        const err = await signIn(identifier, password);
        if (err) {
          setError(err);
          triggerShake();
        } else {
          hapticNotification();
        }
      } else {
        const err = await signUp(email, password, username);
        if (err) {
          setError(err);
          triggerShake();
        } else {
          hapticNotification();
          setInfo(
            'Account created. If email confirmation is on, check your inbox.'
          );
        }
      }
    } catch (e: any) {
      setError(e?.message ?? 'Something went wrong.');
      triggerShake();
    } finally {
      setLoading(false);
    }
  };

  return (
    // `accessible={false}` (28/11, B0 da análise do iPhone): um Pressable é um
    // elemento de acessibilidade por omissão e juntava o ecrã inteiro num só. O
    // VoiceOver (e o Maestro, que vê o mesmo) não chegava ao Email, à Password nem
    // ao "Sign in". O toque fora continua a fechar o teclado.
    <Pressable accessible={false} onPress={Keyboard.dismiss} style={styles.root}>
      {/* Background Gradient */}
      <LinearGradient
        colors={['#0F0F12', '#060608']}
        style={StyleSheet.absoluteFill}
      />

      {/* Background interlocking circles brand image (full-screen layout) */}
      <Image
        source={require('../../assets/login_bg.png')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: insets.top, paddingBottom: insets.bottom + 30 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Spacer to push form below the header circles */}
          <View style={{ height: H * 0.35 }} />

          {/* Wordmark Duotone (Centered, small, subtle gray) */}
          <View style={styles.brand}>
            <Text style={styles.wordmark}>Duotone</Text>
          </View>

          {/* Form Container (Animated for fade-in & shake) */}
          <Animated.View
            style={[
              styles.formContainer,
              {
                opacity: fadeAnim,
                transform: [{ translateX: shakeAnim }],
              },
            ]}
          >
            {aRecuperar ? <>
              <Text style={styles.recuperarTitulo}>Reset your password</Text>
              <RecuperarPassword emailInicial={identifier} aoVoltar={() => setARecuperar(false)} />
            </> : <>
            {/* Entrar ou criar conta: texto com a linha de luz (28/11, E6 da análise
                do iPhone), o seletor da gaveta; era uma pílula. */}
            <SeletorDeTexto
              rotulo="Sign in or create an account"
              opcoes={[{ id: 0, label: 'Sign in' }, { id: 1, label: 'Create account' }]}
              valor={mode}
              aoEscolher={(m) => { setMode(m); setError(null); setInfo(null); }}
              style={styles.seletor}
            />

            {/* Inputs Section */}
            <View style={styles.inputsWrap}>
              {mode === 1 ? (
                <>
                  <Input
                    icon="at-outline"
                    placeholder="Username"
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="username"
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => emailRef.current?.focus()}
                    containerStyle={styles.inputCustom}
                  />
                  {/* Criar conta pede um email (28/11, B5: dizia "Email or username"). */}
                  <Input
                    ref={emailRef}
                    icon="mail-outline"
                    placeholder="Email"
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    autoComplete="email"
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    containerStyle={styles.inputCustom}
                  />
                </>
              ) : (
                // Entrar aceita o email OU o username (`identifier`; 28/11, B5: dizia só "Email").
                <Input
                  icon="person-outline"
                  placeholder="Email or username"
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="username"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  containerStyle={styles.inputCustom}
                />
              )}
              <Input
                ref={passwordRef}
                icon="lock-closed-outline"
                placeholder="Password"
                value={password}
                onChangeText={setPassword}
                returnKeyType="go"
                onSubmitEditing={() => { if (!loading) void submit(); }}
                secureTextEntry={!showPassword}
                textContentType={mode === 1 ? 'newPassword' : 'password'}
                containerStyle={[styles.inputCustom, error ? styles.inputError : null]}
                right={
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setShowPassword(!showPassword);
                    }}
                    hitSlop={8}
                    style={styles.eyeBtn}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={colors.textTertiary}
                    />
                  </Pressable>
                }
              />
            </View>

            {mode === 0 && (
              <Pressable
                onPress={() => {
                  hapticSelection();
                  setError(null);
                  setInfo(null);
                  setARecuperar(true);
                }}
                style={styles.forgotBtn}
                hitSlop={6}
              >
                <Text style={styles.forgotText}>Forgot password?</Text>
              </Pressable>
            )}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            {info ? <Text style={styles.infoText}>{info}</Text> : null}

            {/* Premium off-white solid button at the bottom */}
            <Pressable
              onPress={submit}
              disabled={loading}
              style={({ pressed }) => [
                styles.submitBtn,
                pressed && { opacity: 0.8 },
                loading && { opacity: 0.6 },
              ]}
            >
              {loading ? (
                <ActivityIndicator color={colors.bg} size="small" />
              ) : (
                <Text style={styles.submitBtnText}>
                  {mode === 0 ? 'Sign in' : 'Create account'}
                </Text>
              )}
            </Pressable>
            </>}

            {/* O que a app guarda e as regras (11/11), antes de criar a conta. */}
            <Text style={styles.legalText}>
              By continuing, you agree to the{' '}
              <Text
                accessibilityRole="link"
                style={styles.legalLink}
                onPress={() => { void Linking.openURL(ENDERECO_DA_PRIVACIDADE).catch(() => {}); }}
              >
                {ROTULOS.privacidade}
              </Text>
              .
            </Text>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#060608',
  },

  scrollContent: {
    paddingHorizontal: spacing.xl,
    flexGrow: 1,
    justifyContent: 'flex-start',
  },
  brand: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  wordmark: {
    fontSize: 14,
    fontWeight: '600',
    // Cinzento translúcido — presente mas discreto, integra-se no fundo
    color: 'rgba(235, 235, 245, 0.32)',
    textAlign: 'center',
    textTransform: 'uppercase',
    // Espaçamento largo tipo "etiqueta de marca"
    letterSpacing: 7,
    // O letterSpacing acrescenta espaço a seguir à última letra, o que
    // descentrava o texto — compensa-se com padding igual à esquerda.
    paddingLeft: 7,
  },
  formContainer: {
    width: '100%',
  },
  seletor: { justifyContent: 'center' },
  inputsWrap: {
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  inputCustom: {
    backgroundColor: '#121217',
    borderRadius: 14,
    borderCurve: 'continuous',
    borderColor: '#242430',
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  inputError: {
    borderColor: colors.danger,
  },
  eyeBtn: {
    paddingLeft: spacing.sm,
  },
  recuperarTitulo: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginTop: spacing.md,
  },
  forgotText: {
    fontSize: 13,
    color: '#8E8E93',
    fontWeight: '500',
  },
  errorText: {
    fontSize: 13,
    color: colors.danger,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  infoText: {
    fontSize: 13,
    color: colors.spotify,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  legalText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textTertiary,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  legalLink: {
    color: colors.textSecondary,
    textDecorationLine: 'underline',
  },
  submitBtn: {
    backgroundColor: colors.text,
    borderRadius: 27,
    borderCurve: 'continuous',
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xl,
    width: '100%',
  },
  submitBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.bg,
  },
});
