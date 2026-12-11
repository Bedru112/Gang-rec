import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type AppLanguage = 'pt-BR' | 'en' | 'es' | 'fr';

export interface LanguageOption {
  code: AppLanguage;
  shortLabel: string;
  label: string;
  nativeName: string;
  isPartial: boolean;
  partialNote: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'pt-BR',
    shortLabel: 'PT',
    label: 'Português (Brasil)',
    nativeName: 'Português',
    isPartial: false,
    partialNote: '',
  },
  {
    code: 'en',
    shortLabel: 'EN',
    label: 'English',
    nativeName: 'English',
    isPartial: true,
    partialNote: 'Not 100% translated (Beta)',
  },
  {
    code: 'es',
    shortLabel: 'ES',
    label: 'Español',
    nativeName: 'Español',
    isPartial: true,
    partialNote: 'No está 100% traducido (Beta)',
  },
  {
    code: 'fr',
    shortLabel: 'FR',
    label: 'Français',
    nativeName: 'Français',
    isPartial: true,
    partialNote: 'Pas 100% traduit (Bêta)',
  },
];

const PT_BR = {
  // Language & Partial Notice
  'lang.label': 'Idioma',
  'lang.partialNotice': '',
  'lang.selectTitle': 'Idioma do site',
  'lang.selectHint': 'Inglês, espanhol e francês ainda não estão 100% traduzidos.',
  'lang.partialTagShort': 'Não está 100% traduzido',

  // Common
  'common.settings': 'Configurações',
  'common.enter': 'Entrar',
  'common.back': 'Voltar',
  'common.cancel': 'Cancelar',
  'common.copy': 'Copiar',
  'common.copied': 'Copiado',
  'common.done': 'Pronto',
  'common.close': 'Fechar',
  'common.understood': 'Entendi',
  'common.goHome': 'Voltar ao início',
  'common.reload': 'Recarregar página',
  'common.privacy': 'Privacidade',
  'common.terms': 'Termos',
  'common.cookies': 'Cookies',
  'common.preferences': 'Preferências',
  'common.report': 'Reportar',

  // App Download Prompt
  'prompt.invitePrefix': 'Convite para sala',
  'prompt.title': 'Como você prefere usar o gang rec?',
  'prompt.subtitle':
    'Você pode baixar o aplicativo oficial para Windows (.exe) para rodar mais leve durante os jogos, ou continuar direto pelo navegador.',
  'prompt.pcTitle': 'App para PC (.exe)',
  'prompt.pcRecommended': 'Recomendado',
  'prompt.pcFeat1': 'Menos travamentos na tela e prioridade de GPU fora do navegador',
  'prompt.pcFeat2': 'Detecta automaticamente o jogo aberto',
  'prompt.pcFeat3': 'Captura áudio do sistema e jogos direto',
  'prompt.pcFeat4': 'Atualiza sozinho sempre que o site é atualizado',
  'prompt.downloadInstaller': 'Baixar Instalador (.exe)',
  'prompt.downloadPortable': 'Baixar Versão Portátil (.exe)',
  'prompt.officialDownloads': 'Ver página oficial de downloads',
  'prompt.webTitle': 'Continuar no site',
  'prompt.webDesc':
    'Acesse direto pelo navegador sem instalar nada agora. Você ainda pode baixar o app depois quando quiser nas Configurações.',
  'prompt.pendingInvite': 'Você tem um convite pendente para entrar na sala',
  'prompt.dontAskAgain': 'Não perguntar novamente neste navegador',

  // Welcome / Auth
  'auth.loadingDiscord': 'Finalizando login com Discord...',
  'auth.chooseAccount': 'Escolha uma conta',
  'auth.chooseAccountDesc': 'Selecione uma das suas contas salvas abaixo ou use a conta rápida.',
  'auth.accountReadyDiscord': 'Conta pronta no Discord',
  'auth.accountReadyLocal': 'Conta local pronta (sem Discord)',
  'auth.welcomeBack': 'Sua conta voltou!',
  'auth.welcomeBackDiscord': 'Seu perfil, código fixo e lista de amigos foram carregados pelo Discord.',
  'auth.welcomeBackLocal': 'Seu perfil, código fixo e lista de amigos estão salvos neste dispositivo.',
  'auth.useAccount': 'Usar esta conta e entrar',
  'auth.useAccountRoom': 'Entrar com esta conta na sala',
  'auth.logout': 'Sair da conta',
  'auth.deleteAccount': 'Apagar conta',
  'auth.continueGuest': 'Continuar sem conta (modo visitante)',
  'auth.addAnotherAccount': 'Adicionar outra conta',
  'auth.signInOrCreate': 'Entre ou crie sua conta',
  'auth.createAccountTab': 'Criar conta',
  'auth.haveAccountTab': 'Já tenho conta',
  'auth.createWithDiscord': 'Criar conta com Discord',
  'auth.loginWithDiscord': 'Entrar com Discord',
  'auth.createLocalHeading': 'Criar conta local sem Discord',
  'auth.nickPlaceholder': 'Digite seu nick',
  'auth.createWithoutDiscord': 'Criar sem Discord',
  'auth.privacyFull': 'Política de Privacidade',
  'auth.termsFull': 'Termos de Uso',
  'auth.cookiesFull': 'Política de Cookies',
  'auth.cookiePrefs': 'Preferências de cookies',
  'auth.reportBug': 'Reportar bug / melhoria',

  // Lobby
  'lobby.createRoom': 'Criar sala',
  'lobby.createCall': 'Criar call',
  'lobby.navProfile': 'Meu perfil',
  'lobby.navQuickAccount': 'Conta rápida',
  'lobby.navRooms': 'Salas & Entrar',
  'lobby.appPc': 'App PC (.exe)',
  'lobby.reportShort': 'Reportar bug',
  'lobby.exitGhost': 'Sair do gang ghost',
  'lobby.myAccount': 'Minha conta',
  'lobby.welcomeScreen': 'Tela inicial',
  'lobby.createMobile': 'Criar',
  'lobby.inCallInRoom': 'Em call na sala',
  'lobby.leave': 'Sair',
  'lobby.inviteBanner': 'Você tem um convite para a sala',
  'lobby.joinNow': 'Entrar agora',
  'lobby.profileTitle': 'Meu perfil',
  'lobby.ghostTitle': 'Conta rápida (gang ghost)',
  'lobby.profileDesc': 'Personalize sua foto, banner, cor do nome e conta salva.',
  'lobby.ghostDesc': 'Perfil temporário sem temas, foto customizada ou amigos.',
  'lobby.goToRooms': 'Ir para Salas & Entrar',
  'lobby.ghostLocked': 'Foto, nome e visual padrão travados na conta ghost.',
  'lobby.sessionCode': 'Código da sessão',
  'lobby.openOrJoinCall': 'Abrir ou entrar em call',
  'lobby.exitQuickAccount': 'Sair da conta rápida',
  'lobby.choosePhoto': 'Escolher foto',
  'lobby.changePhoto': 'Trocar foto',
  'lobby.yourNick': 'Seu nick',
  'lobby.bioOptional': 'Bio (opcional)',
  'lobby.bioPlaceholder': 'Conte algo sobre você...',
  'lobby.nameColor': 'Cor do nome',
  'lobby.fixedCode': 'Código fixo',
  'lobby.invisible': 'Invisível',
  'lobby.onlineVisible': 'Online visível',
  'lobby.switchOnline': 'Trocar p/ Online',
  'lobby.switchInvisible': 'Trocar p/ Invisível',
  'lobby.roomsTitle': 'Salas e chamadas',
  'lobby.roomsDesc': 'Crie uma sala ou entre por código, link ou lista pública.',
  'lobby.private': 'Privada',
  'lobby.public': 'Pública',
  'lobby.publicRoomPlaceholder': 'Nome da sala (opcional)',
  'lobby.createPublicRoom': 'Criar sala pública',
  'lobby.createPrivateRoom': 'Criar sala privada',
  'lobby.joinByCode': 'Entrar com código',
  'lobby.joinByLink': 'Entrar com link',
  'lobby.linkPlaceholder': 'Cole o link da sala...',
  'lobby.publicRooms': 'Salas públicas',
  'lobby.noPublicRooms': 'Nenhuma sala pública aberta',
  'lobby.unavailableGhost': 'Indisponível no modo conta rápida',
  'lobby.useCodeOrLink': 'Use código ou link ao lado para entrar em uma call.',
  'lobby.live': 'Ao vivo',
  'lobby.full': 'Lotada',
  'lobby.discordServer': 'Servidor GANG no Discord',

  // Settings
  'settings.subtitle': 'Desempenho da tela, áudio, visual, idioma e app para PC.',
  'settings.tabPerf': 'Desempenho & Tela',
  'settings.tabAudio': 'Áudio & Sons',
  'settings.tabAppearance': 'Aparência',
  'settings.tabDesktop': 'App para PC',
  'settings.perfPresets': 'Perfil de Desempenho (1 clique)',
  'settings.appliesNow': 'Aplica na hora na tela ativa',
  'settings.liteTitle': 'PC Fraco',
  'settings.balancedTitle': 'Equilibrado',
  'settings.ultraTitle': 'PC Forte',
  'settings.resetDefaults': 'Restaurar padrão',

  // Errors & PWA
  'error.404Title': 'Página não encontrada',
  'error.404Message': 'O endereço acessado não existe ou o link de sala está incompleto no gang rec.',
  'pwa.installApp': 'Instalar app',
  'pwa.offline': 'Sem conexão com a internet',
} as const;

export type TranslationKey = keyof typeof PT_BR;

const EN: Record<TranslationKey, string> = {
  'lang.label': 'Language',
  'lang.partialNotice':
    'English translation is partial (not 100% translated — some areas remain in Portuguese).',
  'lang.selectTitle': 'Site language',
  'lang.selectHint': 'English, Spanish, and French are not 100% translated yet.',
  'lang.partialTagShort': 'Not 100% translated',

  'common.settings': 'Settings',
  'common.enter': 'Join',
  'common.back': 'Back',
  'common.cancel': 'Cancel',
  'common.copy': 'Copy',
  'common.copied': 'Copied',
  'common.done': 'Done',
  'common.close': 'Close',
  'common.understood': 'Got it',
  'common.goHome': 'Back to home',
  'common.reload': 'Reload page',
  'common.privacy': 'Privacy',
  'common.terms': 'Terms',
  'common.cookies': 'Cookies',
  'common.preferences': 'Preferences',
  'common.report': 'Report',

  'prompt.invitePrefix': 'Room invite',
  'prompt.title': 'How do you want to use gang rec?',
  'prompt.subtitle':
    'You can download the official Windows app (.exe) for smoother performance during games, or continue directly in your browser.',
  'prompt.pcTitle': 'PC App (.exe)',
  'prompt.pcRecommended': 'Recommended',
  'prompt.pcFeat1': 'Less screen stutter and dedicated GPU priority outside the browser',
  'prompt.pcFeat2': 'Automatically detects your open game',
  'prompt.pcFeat3': 'Captures system and game audio directly',
  'prompt.pcFeat4': 'Auto-updates whenever the website updates',
  'prompt.downloadInstaller': 'Download Installer (.exe)',
  'prompt.downloadPortable': 'Download Portable (.exe)',
  'prompt.officialDownloads': 'View official downloads page',
  'prompt.webTitle': 'Continue on website',
  'prompt.webDesc':
    'Use directly in your browser without installing anything right now. You can still download the PC app anytime from Settings.',
  'prompt.pendingInvite': 'You have a pending invite to join room',
  'prompt.dontAskAgain': "Don't ask again on this browser",

  'auth.loadingDiscord': 'Finishing Discord login...',
  'auth.chooseAccount': 'Choose an account',
  'auth.chooseAccountDesc': 'Select one of your saved accounts below or use the quick account.',
  'auth.accountReadyDiscord': 'Discord account ready',
  'auth.accountReadyLocal': 'Local account ready (no Discord)',
  'auth.welcomeBack': 'Your account is back!',
  'auth.welcomeBackDiscord': 'Your profile, fixed code, and friends list were loaded from Discord.',
  'auth.welcomeBackLocal': 'Your profile, fixed code, and friends list are saved on this device.',
  'auth.useAccount': 'Use this account and continue',
  'auth.useAccountRoom': 'Continue with this account to room',
  'auth.logout': 'Sign out',
  'auth.deleteAccount': 'Delete account',
  'auth.continueGuest': 'Continue without account (guest mode)',
  'auth.addAnotherAccount': 'Add another account',
  'auth.signInOrCreate': 'Sign in or create your account',
  'auth.createAccountTab': 'Create account',
  'auth.haveAccountTab': 'I already have an account',
  'auth.createWithDiscord': 'Create account with Discord',
  'auth.loginWithDiscord': 'Sign in with Discord',
  'auth.createLocalHeading': 'Create local account without Discord',
  'auth.nickPlaceholder': 'Enter your nickname',
  'auth.createWithoutDiscord': 'Create without Discord',
  'auth.privacyFull': 'Privacy Policy',
  'auth.termsFull': 'Terms of Use',
  'auth.cookiesFull': 'Cookie Policy',
  'auth.cookiePrefs': 'Cookie preferences',
  'auth.reportBug': 'Report bug / feedback',

  'lobby.createRoom': 'Create room',
  'lobby.createCall': 'Create call',
  'lobby.navProfile': 'My profile',
  'lobby.navQuickAccount': 'Quick account',
  'lobby.navRooms': 'Rooms & Join',
  'lobby.appPc': 'PC App (.exe)',
  'lobby.reportShort': 'Report bug',
  'lobby.exitGhost': 'Exit gang ghost',
  'lobby.myAccount': 'My account',
  'lobby.welcomeScreen': 'Start screen',
  'lobby.createMobile': 'Create',
  'lobby.inCallInRoom': 'In call in room',
  'lobby.leave': 'Leave',
  'lobby.inviteBanner': 'You have an invite to room',
  'lobby.joinNow': 'Join now',
  'lobby.profileTitle': 'My profile',
  'lobby.ghostTitle': 'Quick account (gang ghost)',
  'lobby.profileDesc': 'Customize your avatar, banner, name color, and saved account.',
  'lobby.ghostDesc': 'Temporary profile without themes, custom avatar, or friends.',
  'lobby.goToRooms': 'Go to Rooms & Join',
  'lobby.ghostLocked': 'Avatar, name, and default dark style locked in ghost mode.',
  'lobby.sessionCode': 'Session code',
  'lobby.openOrJoinCall': 'Open or join a call',
  'lobby.exitQuickAccount': 'Exit quick account',
  'lobby.choosePhoto': 'Choose photo',
  'lobby.changePhoto': 'Change photo',
  'lobby.yourNick': 'Your nickname',
  'lobby.bioOptional': 'Bio (optional)',
  'lobby.bioPlaceholder': 'Tell something about yourself...',
  'lobby.nameColor': 'Name color',
  'lobby.fixedCode': 'Fixed code',
  'lobby.invisible': 'Invisible',
  'lobby.onlineVisible': 'Online visible',
  'lobby.switchOnline': 'Switch to Online',
  'lobby.switchInvisible': 'Switch to Invisible',
  'lobby.roomsTitle': 'Rooms and calls',
  'lobby.roomsDesc': 'Create a room or join by code, link, or public list.',
  'lobby.private': 'Private',
  'lobby.public': 'Public',
  'lobby.publicRoomPlaceholder': 'Room name (optional)',
  'lobby.createPublicRoom': 'Create public room',
  'lobby.createPrivateRoom': 'Create private room',
  'lobby.joinByCode': 'Join with code',
  'lobby.joinByLink': 'Join with link',
  'lobby.linkPlaceholder': 'Paste room link...',
  'lobby.publicRooms': 'Public rooms',
  'lobby.noPublicRooms': 'No public rooms open',
  'lobby.unavailableGhost': 'Unavailable in quick account mode',
  'lobby.useCodeOrLink': 'Use code or link on the left to join a call.',
  'lobby.live': 'Live',
  'lobby.full': 'Full',
  'lobby.discordServer': 'GANG Discord Server',

  'settings.subtitle': 'Screen performance, audio, appearance, language, and PC app.',
  'settings.tabPerf': 'Performance & Screen',
  'settings.tabAudio': 'Audio & Sounds',
  'settings.tabAppearance': 'Appearance',
  'settings.tabDesktop': 'PC App',
  'settings.perfPresets': 'Performance Preset (1 click)',
  'settings.appliesNow': 'Applies immediately to active share',
  'settings.liteTitle': 'Low-End PC',
  'settings.balancedTitle': 'Balanced',
  'settings.ultraTitle': 'High-End PC',
  'settings.resetDefaults': 'Reset defaults',

  'error.404Title': 'Page not found',
  'error.404Message': 'This address does not exist or the room link is incomplete on gang rec.',
  'pwa.installApp': 'Install app',
  'pwa.offline': 'No internet connection',
};

const ES: Record<TranslationKey, string> = {
  'lang.label': 'Idioma',
  'lang.partialNotice':
    'La traducción al español es parcial (no está 100% traducido — algunas partes siguen en portugués).',
  'lang.selectTitle': 'Idioma del sitio',
  'lang.selectHint': 'Inglés, español y francés aún no están 100% traducidos.',
  'lang.partialTagShort': 'No está 100% traducido',

  'common.settings': 'Configuración',
  'common.enter': 'Entrar',
  'common.back': 'Volver',
  'common.cancel': 'Cancelar',
  'common.copy': 'Copiar',
  'common.copied': 'Copiado',
  'common.done': 'Listo',
  'common.close': 'Cerrar',
  'common.understood': 'Entendido',
  'common.goHome': 'Volver al inicio',
  'common.reload': 'Recargar página',
  'common.privacy': 'Privacidad',
  'common.terms': 'Términos',
  'common.cookies': 'Cookies',
  'common.preferences': 'Preferencias',
  'common.report': 'Reportar',

  'prompt.invitePrefix': 'Invitación a la sala',
  'prompt.title': '¿Cómo prefieres usar gang rec?',
  'prompt.subtitle':
    'Puedes descargar la aplicación oficial para Windows (.exe) para jugar más fluido, o continuar directo desde el navegador.',
  'prompt.pcTitle': 'App para PC (.exe)',
  'prompt.pcRecommended': 'Recomendado',
  'prompt.pcFeat1': 'Menos trabas en pantalla y prioridad de GPU fuera del navegador',
  'prompt.pcFeat2': 'Detecta automáticamente el juego abierto',
  'prompt.pcFeat3': 'Captura audio del sistema y juegos directo',
  'prompt.pcFeat4': 'Se actualiza sola cada vez que se actualiza la web',
  'prompt.downloadInstaller': 'Descargar Instalador (.exe)',
  'prompt.downloadPortable': 'Descargar Versión Portátil (.exe)',
  'prompt.officialDownloads': 'Ver página oficial de descargas',
  'prompt.webTitle': 'Continuar en el sitio',
  'prompt.webDesc':
    'Accede directo desde el navegador sin instalar nada ahora. Igual puedes descargar la app después en Configuración.',
  'prompt.pendingInvite': 'Tienes una invitación pendiente para entrar a la sala',
  'prompt.dontAskAgain': 'No preguntar de nuevo en este navegador',

  'auth.loadingDiscord': 'Finalizando inicio de sesión con Discord...',
  'auth.chooseAccount': 'Elige una cuenta',
  'auth.chooseAccountDesc': 'Selecciona una de tus cuentas guardadas abajo o usa la cuenta rápida.',
  'auth.accountReadyDiscord': 'Cuenta lista con Discord',
  'auth.accountReadyLocal': 'Cuenta local lista (sin Discord)',
  'auth.welcomeBack': '¡Tu cuenta ha vuelto!',
  'auth.welcomeBackDiscord': 'Tu perfil, código fijo y amigos se cargaron desde Discord.',
  'auth.welcomeBackLocal': 'Tu perfil, código fijo y amigos están guardados en este dispositivo.',
  'auth.useAccount': 'Usar esta cuenta y entrar',
  'auth.useAccountRoom': 'Entrar con esta cuenta a la sala',
  'auth.logout': 'Cerrar sesión',
  'auth.deleteAccount': 'Eliminar cuenta',
  'auth.continueGuest': 'Continuar sin cuenta (modo invitado)',
  'auth.addAnotherAccount': 'Agregar otra cuenta',
  'auth.signInOrCreate': 'Inicia sesión o crea tu cuenta',
  'auth.createAccountTab': 'Crear cuenta',
  'auth.haveAccountTab': 'Ya tengo cuenta',
  'auth.createWithDiscord': 'Crear cuenta con Discord',
  'auth.loginWithDiscord': 'Entrar con Discord',
  'auth.createLocalHeading': 'Crear cuenta local sin Discord',
  'auth.nickPlaceholder': 'Escribe tu nick',
  'auth.createWithoutDiscord': 'Crear sin Discord',
  'auth.privacyFull': 'Política de Privacidad',
  'auth.termsFull': 'Términos de Uso',
  'auth.cookiesFull': 'Política de Cookies',
  'auth.cookiePrefs': 'Preferencias de cookies',
  'auth.reportBug': 'Reportar error / mejora',

  'lobby.createRoom': 'Crear sala',
  'lobby.createCall': 'Crear llamada',
  'lobby.navProfile': 'Mi perfil',
  'lobby.navQuickAccount': 'Cuenta rápida',
  'lobby.navRooms': 'Salas y Entrar',
  'lobby.appPc': 'App PC (.exe)',
  'lobby.reportShort': 'Reportar error',
  'lobby.exitGhost': 'Salir de gang ghost',
  'lobby.myAccount': 'Mi cuenta',
  'lobby.welcomeScreen': 'Pantalla inicial',
  'lobby.createMobile': 'Crear',
  'lobby.inCallInRoom': 'En llamada en la sala',
  'lobby.leave': 'Salir',
  'lobby.inviteBanner': 'Tienes una invitación para la sala',
  'lobby.joinNow': 'Entrar ahora',
  'lobby.profileTitle': 'Mi perfil',
  'lobby.ghostTitle': 'Cuenta rápida (gang ghost)',
  'lobby.profileDesc': 'Personaliza tu foto, banner, color del nombre y cuenta guardada.',
  'lobby.ghostDesc': 'Perfil temporal sin temas, foto personalizada ni amigos.',
  'lobby.goToRooms': 'Ir a Salas y Entrar',
  'lobby.ghostLocked': 'Foto, nombre y tema oscuro bloqueados en la cuenta ghost.',
  'lobby.sessionCode': 'Código de sesión',
  'lobby.openOrJoinCall': 'Abrir o entrar en llamada',
  'lobby.exitQuickAccount': 'Salir de cuenta rápida',
  'lobby.choosePhoto': 'Elegir foto',
  'lobby.changePhoto': 'Cambiar foto',
  'lobby.yourNick': 'Tu nick',
  'lobby.bioOptional': 'Bio (opcional)',
  'lobby.bioPlaceholder': 'Cuenta algo sobre ti...',
  'lobby.nameColor': 'Color del nombre',
  'lobby.fixedCode': 'Código fijo',
  'lobby.invisible': 'Invisible',
  'lobby.onlineVisible': 'En línea visible',
  'lobby.switchOnline': 'Cambiar a En línea',
  'lobby.switchInvisible': 'Cambiar a Invisible',
  'lobby.roomsTitle': 'Salas y llamadas',
  'lobby.roomsDesc': 'Crea una sala o entra por código, enlace o lista pública.',
  'lobby.private': 'Privada',
  'lobby.public': 'Pública',
  'lobby.publicRoomPlaceholder': 'Nombre de la sala (opcional)',
  'lobby.createPublicRoom': 'Crear sala pública',
  'lobby.createPrivateRoom': 'Crear sala privada',
  'lobby.joinByCode': 'Entrar con código',
  'lobby.joinByLink': 'Entrar con enlace',
  'lobby.linkPlaceholder': 'Pega el enlace de la sala...',
  'lobby.publicRooms': 'Salas públicas',
  'lobby.noPublicRooms': 'No hay salas públicas abiertas',
  'lobby.unavailableGhost': 'No disponible en modo cuenta rápida',
  'lobby.useCodeOrLink': 'Usa código o enlace al lado para entrar en una llamada.',
  'lobby.live': 'En vivo',
  'lobby.full': 'Llena',
  'lobby.discordServer': 'Servidor GANG en Discord',

  'settings.subtitle': 'Rendimiento de pantalla, audio, apariencia, idioma y app PC.',
  'settings.tabPerf': 'Rendimiento y Pantalla',
  'settings.tabAudio': 'Audio y Sonidos',
  'settings.tabAppearance': 'Apariencia',
  'settings.tabDesktop': 'App para PC',
  'settings.perfPresets': 'Perfil de rendimiento (1 clic)',
  'settings.appliesNow': 'Se aplica al instante en la pantalla activa',
  'settings.liteTitle': 'PC Débil',
  'settings.balancedTitle': 'Equilibrado',
  'settings.ultraTitle': 'PC Potente',
  'settings.resetDefaults': 'Restaurar valores',

  'error.404Title': 'Página no encontrada',
  'error.404Message': 'La dirección no existe o el enlace de la sala está incompleto en gang rec.',
  'pwa.installApp': 'Instalar app',
  'pwa.offline': 'Sin conexión a internet',
};

const FR: Record<TranslationKey, string> = {
  'lang.label': 'Langue',
  'lang.partialNotice':
    'La traduction française est partielle (pas 100% traduite — certaines parties restent en portugais).',
  'lang.selectTitle': 'Langue du site',
  'lang.selectHint': "L'anglais, l'espagnol et le français ne sont pas encore traduits à 100%.",
  'lang.partialTagShort': 'Pas 100% traduit',

  'common.settings': 'Paramètres',
  'common.enter': 'Rejoindre',
  'common.back': 'Retour',
  'common.cancel': 'Annuler',
  'common.copy': 'Copier',
  'common.copied': 'Copié',
  'common.done': 'Terminé',
  'common.close': 'Fermer',
  'common.understood': 'Compris',
  'common.goHome': "Retour à l'accueil",
  'common.reload': 'Recharger la page',
  'common.privacy': 'Confidentialité',
  'common.terms': 'Conditions',
  'common.cookies': 'Cookies',
  'common.preferences': 'Préférences',
  'common.report': 'Signaler',

  'prompt.invitePrefix': 'Invitation au salon',
  'prompt.title': 'Comment préférez-vous utiliser gang rec ?',
  'prompt.subtitle':
    "Téléchargez l'application officielle Windows (.exe) pour plus de fluidité en jeu, ou continuez directement dans le navigateur.",
  'prompt.pcTitle': 'App PC (.exe)',
  'prompt.pcRecommended': 'Recommandé',
  'prompt.pcFeat1': "Moins de saccades et priorité GPU hors du navigateur",
  'prompt.pcFeat2': 'Détecte automatiquement le jeu ouvert',
  'prompt.pcFeat3': 'Capture directement le son du système et du jeu',
  'prompt.pcFeat4': 'Se met à jour automatiquement avec le site',
  'prompt.downloadInstaller': "Télécharger l'installateur (.exe)",
  'prompt.downloadPortable': 'Télécharger la version portable (.exe)',
  'prompt.officialDownloads': 'Voir la page officielle de téléchargement',
  'prompt.webTitle': 'Continuer sur le site',
  'prompt.webDesc':
    "Accédez directement depuis le navigateur sans rien installer. Vous pourrez toujours télécharger l'app plus tard dans les Paramètres.",
  'prompt.pendingInvite': 'Vous avez une invitation en attente pour le salon',
  'prompt.dontAskAgain': 'Ne plus demander sur ce navigateur',

  'auth.loadingDiscord': 'Finalisation de la connexion Discord...',
  'auth.chooseAccount': 'Choisissez un compte',
  'auth.chooseAccountDesc': 'Sélectionnez un compte enregistré ci-dessous ou utilisez le compte rapide.',
  'auth.accountReadyDiscord': 'Compte Discord prêt',
  'auth.accountReadyLocal': 'Compte local prêt (sans Discord)',
  'auth.welcomeBack': 'Votre compte est de retour !',
  'auth.welcomeBackDiscord': 'Votre profil, code fixe et amis ont été chargés via Discord.',
  'auth.welcomeBackLocal': 'Votre profil, code fixe et amis sont enregistrés sur cet appareil.',
  'auth.useAccount': 'Utiliser ce compte et entrer',
  'auth.useAccountRoom': 'Entrer avec ce compte dans le salon',
  'auth.logout': 'Se déconnecter',
  'auth.deleteAccount': 'Supprimer le compte',
  'auth.continueGuest': 'Continuer sans compte (mode invité)',
  'auth.addAnotherAccount': 'Ajouter un autre compte',
  'auth.signInOrCreate': 'Connectez-vous ou créez votre compte',
  'auth.createAccountTab': 'Créer un compte',
  'auth.haveAccountTab': "J'ai déjà un compte",
  'auth.createWithDiscord': 'Créer un compte avec Discord',
  'auth.loginWithDiscord': 'Se connecter avec Discord',
  'auth.createLocalHeading': 'Créer un compte local sans Discord',
  'auth.nickPlaceholder': 'Entrez votre pseudo',
  'auth.createWithoutDiscord': 'Créer sans Discord',
  'auth.privacyFull': 'Politique de confidentialité',
  'auth.termsFull': "Conditions d'utilisation",
  'auth.cookiesFull': 'Politique de cookies',
  'auth.cookiePrefs': 'Préférences de cookies',
  'auth.reportBug': 'Signaler un bug / suggestion',

  'lobby.createRoom': 'Créer un salon',
  'lobby.createCall': 'Créer un appel',
  'lobby.navProfile': 'Mon profil',
  'lobby.navQuickAccount': 'Compte rapide',
  'lobby.navRooms': 'Salons & Rejoindre',
  'lobby.appPc': 'App PC (.exe)',
  'lobby.reportShort': 'Signaler un bug',
  'lobby.exitGhost': 'Quitter gang ghost',
  'lobby.myAccount': 'Mon compte',
  'lobby.welcomeScreen': "Écran d'accueil",
  'lobby.createMobile': 'Créer',
  'lobby.inCallInRoom': 'En appel dans le salon',
  'lobby.leave': 'Quitter',
  'lobby.inviteBanner': 'Vous avez une invitation pour le salon',
  'lobby.joinNow': 'Rejoindre',
  'lobby.profileTitle': 'Mon profil',
  'lobby.ghostTitle': 'Compte rapide (gang ghost)',
  'lobby.profileDesc': 'Personnalisez votre avatar, bannière, couleur du nom et compte.',
  'lobby.ghostDesc': 'Profil temporaire sans thèmes, avatar personnalisé ni amis.',
  'lobby.goToRooms': 'Aller aux Salons',
  'lobby.ghostLocked': 'Avatar, nom et thème sombre verrouillés en mode ghost.',
  'lobby.sessionCode': 'Code de session',
  'lobby.openOrJoinCall': 'Ouvrir ou rejoindre un appel',
  'lobby.exitQuickAccount': 'Quitter le compte rapide',
  'lobby.choosePhoto': 'Choisir une photo',
  'lobby.changePhoto': 'Changer de photo',
  'lobby.yourNick': 'Votre pseudo',
  'lobby.bioOptional': 'Bio (optionnel)',
  'lobby.bioPlaceholder': 'Dites quelque chose sur vous...',
  'lobby.nameColor': 'Couleur du nom',
  'lobby.fixedCode': 'Code fixe',
  'lobby.invisible': 'Invisible',
  'lobby.onlineVisible': 'En ligne visible',
  'lobby.switchOnline': 'Passer En ligne',
  'lobby.switchInvisible': 'Passer Invisible',
  'lobby.roomsTitle': 'Salons et appels',
  'lobby.roomsDesc': 'Créez un salon ou rejoignez par code, lien ou liste publique.',
  'lobby.private': 'Privé',
  'lobby.public': 'Public',
  'lobby.publicRoomPlaceholder': 'Nom du salon (optionnel)',
  'lobby.createPublicRoom': 'Créer un salon public',
  'lobby.createPrivateRoom': 'Créer un salon privé',
  'lobby.joinByCode': 'Rejoindre par code',
  'lobby.joinByLink': 'Rejoindre par lien',
  'lobby.linkPlaceholder': 'Collez le lien du salon...',
  'lobby.publicRooms': 'Salons publics',
  'lobby.noPublicRooms': 'Aucun salon public ouvert',
  'lobby.unavailableGhost': 'Indisponible en mode compte rapide',
  'lobby.useCodeOrLink': 'Utilisez un code ou un lien à côté pour rejoindre.',
  'lobby.live': 'En direct',
  'lobby.full': 'Complet',
  'lobby.discordServer': 'Serveur Discord GANG',

  'settings.subtitle': "Performance de l'écran, audio, apparence, langue et app PC.",
  'settings.tabPerf': 'Performance & Écran',
  'settings.tabAudio': 'Audio & Sons',
  'settings.tabAppearance': 'Apparence',
  'settings.tabDesktop': 'App PC',
  'settings.perfPresets': 'Profil de performance (1 clic)',
  'settings.appliesNow': "S'applique immédiatement sur l'écran actif",
  'settings.liteTitle': 'PC Faible',
  'settings.balancedTitle': 'Équilibré',
  'settings.ultraTitle': 'PC Puissant',
  'settings.resetDefaults': 'Réinitialiser',

  'error.404Title': 'Page introuvable',
  'error.404Message': "Cette adresse n'existe pas ou le lien du salon est incomplet sur gang rec.",
  'pwa.installApp': "Installer l'app",
  'pwa.offline': 'Pas de connexion internet',
};

const TRANSLATIONS: Record<AppLanguage, Record<TranslationKey, string>> = {
  'pt-BR': PT_BR,
  en: EN,
  es: ES,
  fr: FR,
};

const LANGUAGE_STORAGE_KEY = 'gangrec_language_v1';

function loadInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'pt-BR';
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'pt-BR' || saved === 'en' || saved === 'es' || saved === 'fr') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'pt-BR';
}

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  currentOption: LanguageOption;
  t: (key: TranslationKey) => string;
  partialNoticeDismissed: boolean;
  dismissPartialNotice: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(loadInitialLanguage);
  const [partialNoticeDismissed, setPartialNoticeDismissed] = useState(false);

  const setLanguage = useCallback((next: AppLanguage) => {
    setLanguageState(next);
    setPartialNoticeDismissed(false);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  const currentOption = useMemo(
    () => LANGUAGE_OPTIONS.find((item) => item.code === language) ?? LANGUAGE_OPTIONS[0],
    [language]
  );

  const t = useCallback(
    (key: TranslationKey) => {
      return TRANSLATIONS[language]?.[key] ?? PT_BR[key];
    },
    [language]
  );

  const dismissPartialNotice = useCallback(() => {
    setPartialNoticeDismissed(true);
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      currentOption,
      t,
      partialNoticeDismissed,
      dismissPartialNotice,
    }),
    [language, setLanguage, currentOption, t, partialNoticeDismissed, dismissPartialNotice]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useI18n(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: 'pt-BR',
      setLanguage: () => {},
      currentOption: LANGUAGE_OPTIONS[0],
      t: (key: TranslationKey) => PT_BR[key],
      partialNoticeDismissed: false,
      dismissPartialNotice: () => {},
    };
  }
  return ctx;
}
