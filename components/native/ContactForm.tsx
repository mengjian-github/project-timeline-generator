"use client";

import { useState } from "react";

export function ContactForm({ strings }: { strings: Record<string, string> }) {
  const t = (k: string) => strings[k] ?? k;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [statusText, setStatusText] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "sending") return;
    if (!email.trim() || !message.trim()) {
      setStatus("error");
      setStatusText(t("contact_failed"));
      return;
    }
    setStatus("sending");
    setStatusText(t("contact_sending"));
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
          path: window.location.pathname,
        }),
      });
      if (res.ok) {
        setStatus("ok");
        setStatusText(t("contact_sent"));
        setMessage("");
      } else if (res.status === 429) {
        setStatus("error");
        setStatusText(t("contact_rate_limited"));
      } else {
        setStatus("error");
        setStatusText(t("contact_failed"));
      }
    } catch {
      setStatus("error");
      setStatusText(t("contact_failed"));
    }
  }

  return (
    <form className="pt-contact-form" data-shipsite-contact="" onSubmit={onSubmit} noValidate={false}>
      <div className="pt-field">
        <label htmlFor="contact-name">{t("contact_name")}</label>
        <input
          id="contact-name"
          name="name"
          type="text"
          maxLength={120}
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="pt-field">
        <label htmlFor="contact-email">{t("contact_email")}</label>
        <input
          id="contact-email"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="pt-field">
        <label htmlFor="contact-message">{t("contact_message")}</label>
        <textarea
          id="contact-message"
          name="message"
          required
          rows={6}
          maxLength={5000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </div>
      <button
        type="submit"
        className="pt-primary"
        aria-busy={status === "sending" ? "true" : undefined}
        disabled={status === "sending"}
      >
        {status === "sending" ? t("contact_sending") : t("contact_send")}
      </button>
      <p data-shipsite-status="" role="status" aria-live="polite" className={`pt-status-line pt-status-${status}`}>
        {statusText}
      </p>
    </form>
  );
}
