import { useEffect, useState } from 'react';
import { Cookie, Download, FileText, ShieldCheck, Trash2, X } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';
import type { SavedAccountProfile } from '../types/room';

export type LegalTab = 'privacy' | 'terms' | 'cookies';

interface LegalModalProps {
  isOpen: boolean;
  initialTab: LegalTab;
  userCode: string;
  account: SavedAccountProfile | null;
  onClose: () => void;
  onDeleteLocalData: () => void;
  onDeleteSavedAccount: () => Promise<boolean>;
}

export function LegalModal({
  isOpen,
  initialTab,
  userCode,
  account,
  onClose,
  onDeleteLocalData,
  onDeleteSavedAccount,
}: LegalModalProps) {
  const { t, language } = useI18n();
  const [tab, setTab] = useState<LegalTab>(initialTab);
  const [confirmErase, setConfirmErase] = useState(false);
  const [erasing, setErasing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setConfirmErase(false);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const handleExportMyData = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        app: 'gang rec',
        userCode,
        localStorage: {
          profile: JSON.parse(localStorage.getItem('gangrec_profile_v1') || 'null'),
          friends: JSON.parse(localStorage.getItem('gangrec_friends_v1') || '[]'),
          appearOffline: localStorage.getItem('gangrec_appear_offline_v1'),
          currentGame: localStorage.getItem('gangrec_current_game_v1'),
          cookieConsent: JSON.parse(localStorage.getItem('gangrec_cookie_consent_v1') || 'null'),
        },
        savedAccount: account,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = language === 'en' ? `gang-rec-my-data-${userCode}.json` : `gang-rec-meus-dados-${userCode}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // ignore
    }
  };

  const handleConfirmEraseAll = async () => {
    setErasing(true);
    try {
      if (account) {
        await onDeleteSavedAccount();
      }
      onDeleteLocalData();
      setConfirmErase(false);
      onClose();
    } finally {
      setErasing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[88dvh] rounded-lg bg-[#0D0E13] border border-zinc-800 shadow-xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between gap-3 shrink-0 bg-[#0A0B0F]">
          <div>
            <h2 id="legal-modal-title" className="text-base sm:text-lg font-display font-semibold text-white">
              {t('legal.modalTitle')}
            </h2>
            <p className="text-[11px] text-zinc-500">
              {t('legal.modalSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-zinc-800/80 flex flex-wrap gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-t-md text-xs font-medium border-b-2 transition-colors ${
              tab === 'privacy'
                ? 'border-white text-white bg-zinc-900/60'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t('auth.privacyFull')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-t-md text-xs font-medium border-b-2 transition-colors ${
              tab === 'terms'
                ? 'border-white text-white bg-zinc-900/60'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{t('auth.termsFull')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('cookies')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-t-md text-xs font-medium border-b-2 transition-colors ${
              tab === 'cookies'
                ? 'border-white text-white bg-zinc-900/60'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Cookie className="w-3.5 h-3.5" />
            <span>{t('auth.cookiesFull')}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs sm:text-sm text-zinc-300 leading-relaxed">
          {language === 'en' ? (
            <>
              {tab === 'privacy' && (
                <>
                  <p className="text-[11px] font-mono text-zinc-500">
                    Last updated: December 2026 · Controller: gang rec developer (bedru)
                  </p>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">1. Data collected and purpose (LGPD Art. 7)</h3>
                    <p>
                      <strong>gang rec</strong> is designed to work without mandatory registration. When browsing as a guest, we only process what you provide: your random identifier code (<span className="font-mono text-zinc-200">{userCode}</span>), nickname, optional profile avatar, optional bio, currently playing status, and your friend codes list.
                    </p>
                    <p>
                      If you optionally link a <strong>Discord</strong> account to sync your profile across devices, we also store your Discord user ID, display name, and avatar solely to authenticate and restore your profile and friend list.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">2. Calls, screen sharing, and minichat</h3>
                    <p>
                      Audio, camera, and screen share streams flow in real time over <strong>WebRTC</strong> (direct peer connections using public STUN servers only for network discovery). The <strong>gang rec</strong> server does not record or store any video, audio, or screen frames. When you click &ldquo;Record clip&rdquo;, the <span className="font-mono">.webm</span> recording is created exclusively on your own device.
                    </p>
                    <p>
                      Messages sent in the room minichat live strictly in temporary server memory during an active room and are wiped automatically once everyone leaves.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">3. Third parties &amp; international transfers</h3>
                    <p>
                      We never sell your data or share it with ad networks. Technical processing only involves server hosting infrastructure, public STUN discovery, and Discord if you choose to link an account.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">4. Your data rights</h3>
                    <p>
                      At any time you can export, inspect, update, or erase your local data and saved account using the buttons below, or open an issue via our project repository (<span className="font-mono text-zinc-200">github.com/Bedru112/Gang-rec</span>).
                    </p>
                  </section>
                </>
              )}

              {tab === 'terms' && (
                <>
                  <p className="text-[11px] font-mono text-zinc-500">
                    Governed by Brazilian law (Marco Civil da Internet · Law 12.965/2014)
                  </p>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">1. Acceptance &amp; service</h3>
                    <p>
                      <strong>gang rec</strong> is a free voice, video, screen-sharing, and ephemeral minichat service. By creating or joining a call, you agree to these Terms of Use.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">2. Minimum age &amp; minor protection</h3>
                    <p>
                      This service is intended for users aged 13 and older. Minors must use the platform with permission and supervision from a parent or legal guardian.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">3. Conduct &amp; content responsibility</h3>
                    <p>
                      Each participant is solely responsible for the audio, camera, shared screen, and chat messages they transmit. You may not use the service to:
                    </p>
                    <ul className="list-disc pl-5 space-y-1 text-zinc-400">
                      <li>Broadcast illegal, violent, abusive content or anything violating child safety laws;</li>
                      <li>Stream copyrighted material or confidential third-party data without authorization;</li>
                      <li>Harass, threaten, invade privacy, or attempt to disrupt the server or other participants.</li>
                    </ul>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">4. Host controls &amp; availability</h3>
                    <p>
                      Room hosts can approve or decline join requests, set participant caps, mute participants, and kick users from the call. As a free community service, uptime (SLA) is not guaranteed against third-party network outages.
                    </p>
                  </section>
                </>
              )}

              {tab === 'cookies' && (
                <>
                  <p className="text-[11px] font-mono text-zinc-500">
                    Cookie &amp; local storage transparency notice
                  </p>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">1. What we use</h3>
                    <p>
                      <strong>gang rec</strong> uses zero advertising cookies, tracking pixels, or third-party behavioral analytics. We only store strictly necessary preferences locally and an optional session cookie if you link Discord.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold text-white">2. Storage breakdown</h3>
                    <div className="rounded-md border border-zinc-800 overflow-hidden text-xs">
                      <div className="grid grid-cols-3 bg-zinc-900/90 px-3 py-2 font-semibold text-zinc-200 border-b border-zinc-800">
                        <span>Key / Cookie</span>
                        <span>Type</span>
                        <span>Purpose</span>
                      </div>
                      <div className="grid grid-cols-3 px-3 py-2 border-b border-zinc-800/70 gap-2">
                        <span className="font-mono text-[11px] text-zinc-200 break-all">gangrec_permanent_code_v1</span>
                        <span className="text-zinc-400">Essential (localStorage)</span>
                        <span className="text-zinc-400">Keeps your fixed friend code in the browser.</span>
                      </div>
                      <div className="grid grid-cols-3 px-3 py-2 border-b border-zinc-800/70 gap-2">
                        <span className="font-mono text-[11px] text-zinc-200 break-all">gangrec_profile_v1 / friends_v1</span>
                        <span className="text-zinc-400">Essential (localStorage)</span>
                        <span className="text-zinc-400">Stores your nickname, avatar, bio, and friends list.</span>
                      </div>
                      <div className="grid grid-cols-3 px-3 py-2 border-b border-zinc-800/70 gap-2">
                        <span className="font-mono text-[11px] text-zinc-200 break-all">gangrec_cookie_consent_v1</span>
                        <span className="text-zinc-400">Essential (localStorage)</span>
                        <span className="text-zinc-400">Remembers your cookie consent choice.</span>
                      </div>
                      <div className="grid grid-cols-3 px-3 py-2 gap-2">
                        <span className="font-mono text-[11px] text-zinc-200 break-all">gangrec_session</span>
                        <span className="text-zinc-400">Optional (HttpOnly Cookie)</span>
                        <span className="text-zinc-400">Set only if you link Discord for cross-device sync.</span>
                      </div>
                    </div>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">3. How to manage or delete</h3>
                    <p>
                      You can clear cookies and browser storage anytime in your browser settings, or use the export and erase controls right below.
                    </p>
                  </section>
                </>
              )}
            </>
          ) : (
            <>
              {tab === 'privacy' && (
                <>
                  <p className="text-[11px] font-mono text-zinc-500">
                    Última atualização: dezembro de 2026 · Controlador: desenvolvedor do gang rec (bedru)
                  </p>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">1. Dados coletados e finalidade (LGPD Art. 7º)</h3>
                    <p>
                      O <strong>gang rec</strong> foi criado para funcionar sem cadastro obrigatório. Ao usar o site como visitante, tratamos apenas os dados que você informa: seu código identificador aleatório (<span className="font-mono text-zinc-200">{userCode}</span>), nick, foto de perfil opcional, bio opcional, jogo exibido no status e lista de códigos de amigos.
                    </p>
                    <p>
                      Caso você opte voluntariamente por conectar uma conta <strong>Discord</strong> para salvar seus dados entre dispositivos, armazenamos também o identificador único do Discord, nome de exibição e avatar vinculados exclusivamente para autenticar e restaurar seu perfil e lista de amigos.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">2. Chamadas, compartilhamento de tela e minichat</h3>
                    <p>
                      Os fluxos de áudio, câmera e compartilhamento de tela trafegam em tempo real via <strong>WebRTC</strong> (conexão direta entre participantes, utilizando servidores STUN públicos apenas para descoberta de rede/IP técnico). O servidor do <strong>gang rec</strong> não grava nem armazena vídeo, áudio ou imagens de tela. Quando você usa o botão &ldquo;Gravar clipe&rdquo;, o arquivo <span className="font-mono">.webm</span> é gerado exclusivamente no seu próprio aparelho.
                    </p>
                    <p>
                      As mensagens enviadas no minichat da chamada permanecem apenas em memória temporária durante a sala ativa e são apagadas automaticamente quando todos os participantes saem.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">3. Compartilhamento com terceiros e transferência internacional (Art. 33)</h3>
                    <p>
                      Não vendemos nem compartilhamos seus dados com empresas de publicidade. O processamento técnico envolve apenas a infraestrutura de hospedagem do servidor, os servidores STUN públicos para conexão WebRTC e, se você escolher fazer login opcional, o Discord (sujeito às políticas do Discord, podendo envolver servidores fora do Brasil).
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">4. Seus direitos como titular (LGPD Art. 18)</h3>
                    <p>
                      A qualquer momento você pode confirmar a existência de tratamento, acessar, exportar, corrigir ou excluir seus dados locais e sua conta salva utilizando os botões abaixo, ou abrir uma solicitação pelos canais oficiais do projeto (<span className="font-mono text-zinc-200">github.com/Bedru112/Gang-rec</span>).
                    </p>
                  </section>
                </>
              )}

              {tab === 'terms' && (
                <>
                  <p className="text-[11px] font-mono text-zinc-500">
                    Regido pelas leis da República Federativa do Brasil (Marco Civil da Internet · Lei nº 12.965/2014)
                  </p>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">1. Aceitação e serviço</h3>
                    <p>
                      O <strong>gang rec</strong> é uma ferramenta gratuita de chamadas de voz, vídeo, compartilhamento de tela e minichat temporário. Ao criar ou entrar em uma sala, você concorda com estes Termos de Uso.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">2. Idade mínima e proteção de menores (ECA e LGPD Art. 14)</h3>
                    <p>
                      O uso é destinado a maiores de 13 anos. Caso o usuário seja criança ou adolescente nos termos da legislação brasileira, o uso deve ocorrer com autorização e supervisão de seus pais ou responsáveis legais.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">3. Conduta e responsabilidade pelo conteúdo</h3>
                    <p>
                      Cada participante é integralmente responsável pelo áudio, câmera, tela compartilhada e mensagens que envia na chamada. É estritamente proibido utilizar o serviço para:
                    </p>
                    <ul className="list-disc pl-5 space-y-1 text-zinc-400">
                      <li>Divulgar conteúdo ilegal, violento, discriminatório ou que viole direitos de crianças e adolescentes;</li>
                      <li>Transmitir material protegido por direitos autorais ou dados confidenciais de terceiros sem autorização;</li>
                      <li>Praticar assédio, ameaças, invasão de privacidade ou tentativas de ataque ao servidor e aos participantes.</li>
                    </ul>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">4. Poderes do anfitrião e disponibilidade</h3>
                    <p>
                      Quem cria ou recebe a coroa de anfitrião da sala pode aprovar ou recusar entradas pela lista de amigos, definir limite de pessoas, silenciar microfones e expulsar participantes da chamada. Como serviço gratuito, não há garantia de disponibilidade contínua (SLA) nem responsabilidade por instabilidades de rede ou quedas de terceiros.
                    </p>
                  </section>
                </>
              )}

              {tab === 'cookies' && (
                <>
                  <p className="text-[11px] font-mono text-zinc-500">
                    Transparência conforme orientações da ANPD e Art. 9º da LGPD
                  </p>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">1. O que usamos</h3>
                    <p>
                      O <strong>gang rec</strong> não utiliza cookies de publicidade, pixels de rastreamento ou analytics invasivos de terceiros. Utilizamos apenas tecnologias estritamente necessárias para o funcionamento do app e, opcionalmente, para manter sua sessão caso você escolha conectar o Discord.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold text-white">2. Detalhamento do armazenamento</h3>
                    <div className="rounded-md border border-zinc-800 overflow-hidden text-xs">
                      <div className="grid grid-cols-3 bg-zinc-900/90 px-3 py-2 font-semibold text-zinc-200 border-b border-zinc-800">
                        <span>Chave / Cookie</span>
                        <span>Tipo</span>
                        <span>Finalidade</span>
                      </div>
                      <div className="grid grid-cols-3 px-3 py-2 border-b border-zinc-800/70 gap-2">
                        <span className="font-mono text-[11px] text-zinc-200 break-all">gangrec_permanent_code_v1</span>
                        <span className="text-zinc-400">Essencial (localStorage)</span>
                        <span className="text-zinc-400">Manter seu código fixo de amigo no navegador.</span>
                      </div>
                      <div className="grid grid-cols-3 px-3 py-2 border-b border-zinc-800/70 gap-2">
                        <span className="font-mono text-[11px] text-zinc-200 break-all">gangrec_profile_v1 / friends_v1</span>
                        <span className="text-zinc-400">Essencial (localStorage)</span>
                        <span className="text-zinc-400">Guardar seu nick, foto, bio e lista de amigos.</span>
                      </div>
                      <div className="grid grid-cols-3 px-3 py-2 border-b border-zinc-800/70 gap-2">
                        <span className="font-mono text-[11px] text-zinc-200 break-all">gangrec_cookie_consent_v1</span>
                        <span className="text-zinc-400">Essencial (localStorage)</span>
                        <span className="text-zinc-400">Registrar sua escolha no aviso de cookies.</span>
                      </div>
                      <div className="grid grid-cols-3 px-3 py-2 gap-2">
                        <span className="font-mono text-[11px] text-zinc-200 break-all">gangrec_session</span>
                        <span className="text-zinc-400">Opcional (Cookie HttpOnly)</span>
                        <span className="text-zinc-400">Criado somente se você conectar o Discord para salvar sua conta.</span>
                      </div>
                    </div>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white">3. Como gerenciar ou remover</h3>
                    <p>
                      Você pode limpar cookies e armazenamento local nas configurações do seu navegador a qualquer momento, ou usar os botões de exportação e exclusão logo abaixo.
                    </p>
                  </section>
                </>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-800/80 bg-[#0A0B0F] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportMyData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('legal.exportBtn')}</span>
            </button>

            {!confirmErase ? (
              <button
                type="button"
                onClick={() => setConfirmErase(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-red-300 hover:bg-red-950/50 hover:border-red-900/60 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{account ? t('legal.deleteAccountBtn') : t('legal.deleteLocalBtn')}</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={erasing}
                  onClick={() => void handleConfirmEraseAll()}
                  className="px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-500 transition-colors disabled:opacity-50"
                >
                  {erasing ? t('auth.deleting') : t('legal.confirmDeleteBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmErase(false)}
                  className="px-2.5 py-1.5 rounded-md bg-zinc-800 text-zinc-300 text-xs hover:text-white transition-colors"
                >
                  {t('common.cancel')}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
          >
            {t('common.understood')}
          </button>
        </div>
      </div>
    </div>
  );
}
