package com.musbahi.fatebinder;

import android.content.Context;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;

import java.util.Locale;
import java.util.function.BiConsumer;

/**
 * The phone's own text-to-speech, lent to the page. A web view has no speech of
 * its own. Every line asked for is answered exactly once, spoken or not, so the
 * cave never waits on a phone that cannot talk.
 */
final class PhoneVoice extends UtteranceProgressListener {
    private final BiConsumer<Integer, Boolean> done;
    private final TextToSpeech engine;
    private volatile boolean ready;

    /** {@code done} is given the number of a line and whether it was spoken. */
    PhoneVoice(Context context, BiConsumer<Integer, Boolean> done) {
        this.done = done;
        engine = new TextToSpeech(context.getApplicationContext(), this::start);
    }

    private void start(int status) {
        if (status != TextToSpeech.SUCCESS) return;
        int known = engine.setLanguage(Locale.UK);
        if (known < TextToSpeech.LANG_AVAILABLE) known = engine.setLanguage(Locale.ENGLISH);
        if (known < TextToSpeech.LANG_AVAILABLE) return;
        // Low and slow, without going so low that some engines turn to mud.
        engine.setPitch(0.55f);
        engine.setSpeechRate(0.84f);
        engine.setOnUtteranceProgressListener(this);
        ready = true;
    }

    @JavascriptInterface
    public void speak(int id, String text, float volume) {
        if (!ready || text == null || text.isEmpty()) { done.accept(id, false); return; }
        Bundle how = new Bundle();
        how.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, Math.max(0f, Math.min(1f, volume)));
        String line = text.substring(0, Math.min(text.length(), TextToSpeech.getMaxSpeechInputLength() - 1));
        if (engine.speak(line, TextToSpeech.QUEUE_FLUSH, how, Integer.toString(id)) != TextToSpeech.SUCCESS) {
            done.accept(id, false);
        }
    }

    @JavascriptInterface
    public void stop() {
        if (ready) engine.stop();
    }

    void close() {
        ready = false;
        engine.shutdown();
    }

    @Override public void onStart(String id) { }
    @Override public void onDone(String id) { done.accept(Integer.parseInt(id), true); }
    @Override public void onError(String id) { done.accept(Integer.parseInt(id), false); }
}
