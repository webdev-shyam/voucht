"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { toast } from "@/components/ui/use-toast";

type GoogleCredentialResponse = {
  credential?: string;
};

type GoogleButtonOptions = {
  theme?: "outline" | "filled_blue" | "filled_black";
  size?: "large" | "medium" | "small";
  text?: "signin_with" | "signup_with" | "continue_with" | "signin";
  shape?: "rectangular" | "pill" | "circle" | "square";
  logo_alignment?: "left" | "center";
  width?: number;
};

type GoogleIdentityApi = {
  initialize: (options: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    nonce?: string;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: "signin" | "signup" | "use";
    ux_mode?: "popup";
    use_fedcm_for_prompt?: boolean;
  }) => void;
  renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void;
};

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleIdentityApi;
      };
    };
  }
}

type Props = {
  mode: "signin" | "signup";
  onSuccess: () => void;
  onFallback: () => void;
};

async function createNoncePair(): Promise<[string, string]> {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  const nonce = btoa(String.fromCharCode(...randomBytes));
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(nonce)
  );
  const hashedNonce = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  return [nonce, hashedNonce];
}

export function GoogleSignInButton({ mode, onSuccess, onFallback }: Props) {
  const buttonContainer = useRef<HTMLDivElement>(null);
  const onSuccessRef = useRef(onSuccess);
  const [loadError, setLoadError] = useState(false);
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    if (!clientId || !isSupabaseConfigured()) return;

    let active = true;
    let script: HTMLScriptElement | null = null;
    let attachedLoadHandler: (() => void) | null = null;

    const renderGoogleButton = async () => {
      const googleId = window.google?.accounts?.id;
      const container = buttonContainer.current;
      if (!active || !googleId || !container) return;

      try {
        const [nonce, hashedNonce] = await createNoncePair();
        if (!active) return;

        googleId.initialize({
          client_id: clientId,
          nonce: hashedNonce,
          context: mode,
          ux_mode: "popup",
          use_fedcm_for_prompt: true,
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: async (response) => {
            if (!response.credential) {
              toast({
                title: "Google sign-in could not be completed",
                description: "Google did not return an identity token. Please try again.",
                variant: "destructive",
              });
              return;
            }

            try {
              const supabase = createClient();
              const { error } = await supabase.auth.signInWithIdToken({
                provider: "google",
                token: response.credential,
                nonce,
              });

              if (error) {
                toast({
                  title: "Google sign-in failed",
                  description: error.message,
                  variant: "destructive",
                });
                return;
              }

              onSuccessRef.current();
            } catch (error: unknown) {
              toast({
                title: "Google sign-in failed",
                description:
                  error instanceof Error ? error.message : "Please try again.",
                variant: "destructive",
              });
            }
          },
        });

        container.replaceChildren();
        googleId.renderButton(container, {
          theme: "outline",
          size: "large",
          text: mode === "signup" ? "signup_with" : "signin_with",
          shape: "rectangular",
          logo_alignment: "left",
          width: Math.min(360, Math.max(240, Math.floor(container.clientWidth))),
        });
      } catch (error) {
        console.error("Google Identity Services initialization failed:", error);
        setLoadError(true);
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );

    if (window.google?.accounts?.id) {
      void renderGoogleButton();
    } else if (existingScript) {
      script = existingScript;
      attachedLoadHandler = () => void renderGoogleButton();
      script.addEventListener("load", attachedLoadHandler, { once: true });
    } else {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      attachedLoadHandler = () => void renderGoogleButton();
      script.addEventListener("load", attachedLoadHandler, { once: true });
      script.addEventListener(
        "error",
        () => {
          if (active) setLoadError(true);
        },
        { once: true }
      );
      document.head.appendChild(script);
    }

    return () => {
      active = false;
      if (script && attachedLoadHandler) {
        script.removeEventListener("load", attachedLoadHandler);
      }
    };
  }, [clientId, mode]);

  if (!clientId || !isSupabaseConfigured()) {
    return (
      <Button
        variant="outline"
        type="button"
        className="w-full h-11 border-white/10 bg-white/5 hover:bg-white/10 text-white rounded-xl gap-2.5"
        onClick={onFallback}
      >
        Continue with Google
      </Button>
    );
  }

  return (
    <div className="w-full flex flex-col items-center gap-2">
      <div
        ref={buttonContainer}
        className="min-h-10 w-full flex justify-center"
        aria-label={mode === "signup" ? "Sign up with Google" : "Sign in with Google"}
      />
      {loadError ? (
        <div className="w-full space-y-2">
          <p className="text-xs text-red-400 text-center">
            Google&apos;s sign-in button could not load. You can retry or use the
            standard sign-in window.
          </p>
          <Button
            variant="outline"
            type="button"
            className="w-full h-10 border-white/10 bg-white/5 text-white rounded-xl"
            onClick={onFallback}
          >
            Use standard Google sign-in
          </Button>
        </div>
      ) : null}
    </div>
  );
}
