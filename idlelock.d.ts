// IdleLock v1.1.0 の型定義
// https://github.com/monou-jp/idlelock

declare namespace IdleLock {
    type Mode = 'cover' | 'logout';
    type Lang = 'ja' | 'en';

    interface Texts {
        /** 隠したときの見出し */
        title?: string;
        /** 隠したときの説明（verify なし） */
        message?: string;
        /** 隠したときの説明（verify あり） */
        verifyMessage?: string;
        /** ログアウトしたときの説明 */
        logoutMessage?: string;
        /** 戻すボタンの文言 */
        resume?: string;
        /** 隠している間のタブの題名 */
        maskTitle?: string;
        /** 予告の文言。{sec} が残り秒数に置き換わる */
        warnText?: string;
        /** 予告のボタンの文言 */
        stay?: string;
        passwordLabel?: string;
        /** パスワードが違うときの文言 */
        wrong?: string;
        /** パスワードが空のときの文言 */
        empty?: string;
        /** 隠した時刻の文言。{time} が HH:MM に置き換わる。空文字で出さない */
        sinceText?: string;
    }

    interface Options extends Texts {
        /** 隠すまでの秒数（5以上）。既定 300 */
        timeout?: number;
        /** 何秒前から予告するか。0 で予告なし。既定 30 */
        warn?: number;
        /** cover: 画面を隠す / logout: ログアウトする。既定 cover */
        mode?: Mode;
        /** 同じ名前のタブどうしで連動する。既定 default */
        scope?: string;
        /** 文言の言語。既定 ja */
        lang?: Lang;
        /** ログアウト後に移るURL */
        logoutUrl?: string;
        /** POST でログアウトするフォームのセレクタ */
        logoutForm?: string;
        /** パスワードを確かめる関数。true（または true になる Promise）で戻す */
        verify?: ((password: string) => boolean | Promise<boolean>) | null;
        /** パスワードを POST して確かめる、同じオリジンのURL。2xx なら戻す */
        verifyUrl?: string;
        /** verifyUrl に送る項目名。既定 password */
        verifyField?: string;
        /** 続けて何回間違えたらログアウトするか。0 で制限しない。logoutUrl か logoutForm が必要 */
        maxAttempts?: number;
        /** 操作があったとき、最短60秒おきに POST するURL */
        pingUrl?: string;
        /** すぐに隠すキー。例: 'Ctrl+Alt+L' */
        hotkey?: string;
        /** 全タブを閉じていた時間も数える */
        countClosed?: boolean;
        onLock?: ((e: { remote: boolean; logout: boolean }) => void) | null;
        onUnlock?: ((e: { remote: boolean }) => void) | null;
        onWarn?: ((secondsLeft: number) => void) | null;
        /** 操作があったとき、最短60秒おきに呼ぶ */
        onActivity?: (() => void | Promise<unknown>) | null;
        /** 現在時刻を返す関数（テスト用） */
        now?: (() => number) | null;
    }

    interface GlobalConfig extends Options {
        /** false で自動で始めない。true で data-idlelock がなくても始める */
        autoInit?: boolean;
    }

    interface Phase { state: 'active' | 'warn' | 'lock'; left: number; }

    interface Api {
        readonly version: string;
        /** 始める。すでに動いていれば止めてから始める */
        start(options?: Options): Api;
        /** 止める。隠していれば戻す（保存した状態は残る） */
        stop(): void;
        /** すぐに隠す */
        lock(): void;
        /** 戻す（mode: 'cover' のときだけ） */
        unlock(): void;
        /** 保存した状態を消す。ログイン直後に呼ぶ */
        reset(scope?: string): void;
        /** 一時停止する（動画の再生中や長い処理の間など）。ほかのタブも隠れない */
        pause(): void;
        /** 一時停止をやめ、数え直す */
        resume(): void;
        /** 操作があったことにする */
        touch(): void;
        /** 隠すまでの残り秒数。隠していれば 0、動いていなければ null */
        remaining(): number | null;
        isLocked(): boolean;
        isPaused(): boolean;
        phase(elapsed: number, timeout: number, warn: number): Phase;
    }
}

declare const IdleLock: IdleLock.Api;

declare global {
    interface Window {
        IdleLock: IdleLock.Api;
        IDLELOCK_CONFIG?: IdleLock.GlobalConfig;
    }
    interface DocumentEventMap {
        'idlelock:lock': CustomEvent<{ remote: boolean; logout: boolean }>;
        'idlelock:unlock': CustomEvent<{ remote: boolean }>;
        'idlelock:warn': CustomEvent<{ left: number }>;
    }
}

export = IdleLock;
export as namespace IdleLock;
