package com.kagenime.app

import android.app.Activity
import android.os.Handler
import android.os.Looper
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import org.json.JSONObject

// A single opt-in rewarded placement. Only the network may serve an ad pod.
internal class EpisodeAds(private val host: Activity) {
    private val unit = host.getString(R.string.admob_rewarded)
    private val consent by lazy { UserMessagingPlatform.getConsentInformation(host) }
    private val main = Handler(Looper.getMainLooper())
    private var requested = false
    private var initialized = false
    private var closed = false
    private var pending: NativeModule.PluginCall? = null
    private var showing = false
    private var rewarded = false
    private val timeout = Runnable { if (!showing) finish() }

    fun prepare() {
        if (requested || unit.isBlank() || closed) return
        requested = true
        consent.requestConsentInfoUpdate(host, ConsentRequestParameters.Builder().build(), {
            if (!closed) UserMessagingPlatform.loadAndShowConsentFormIfRequired(host) { initialize() }
        }, { initialize() })
    }

    private fun initialize() {
        if (closed || !consent.canRequestAds() || initialized) return
        initialized = true
        MobileAds.initialize(host) {}
    }

    fun info(call: NativeModule.PluginCall) {
        val enabled = unit.isNotBlank() && !closed
        call.resolve(JSONObject().put("enabled", enabled && initialized && consent.canRequestAds())
            .put("privacy", enabled && consent.privacyOptionsRequirementStatus ==
                ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED))
    }

    fun privacy(call: NativeModule.PluginCall) {
        if (unit.isBlank() || closed) { call.resolve(); return }
        UserMessagingPlatform.showPrivacyOptionsForm(host) { error ->
            initialize()
            if (error == null) call.resolve() else call.reject("Pilihan privasi belum tersedia")
        }
    }

    private fun finish() {
        main.removeCallbacks(timeout)
        val call = pending
        pending = null
        showing = false
        call?.resolve(JSONObject().put("rewarded",rewarded))
        rewarded = false
    }

    fun show(call: NativeModule.PluginCall) {
        if (closed || !initialized || pending != null || !consent.canRequestAds()) {
            call.resolve(); return
        }
        pending = call
        main.postDelayed(timeout, 10000L)
        try {
            RewardedAd.load(host, unit, AdRequest.Builder().build(), object : RewardedAdLoadCallback() {
                override fun onAdFailedToLoad(error: LoadAdError) { if (pending === call) finish() }
                override fun onAdLoaded(ad: RewardedAd) {
                    if (pending !== call || closed) return
                    if (!host.hasWindowFocus() || host.isFinishing || host.isDestroyed || !consent.canRequestAds()) {
                        finish(); return
                    }
                    showing = true
                    main.removeCallbacks(timeout)
                    ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                        override fun onAdDismissedFullScreenContent() { finish() }
                        override fun onAdFailedToShowFullScreenContent(error: AdError) { finish() }
                    }
                    try { ad.show(host) { if (pending === call) rewarded = true } }
                    catch (_: Exception) { finish() }
                }
            })
        } catch (_: Exception) { finish() }
    }
    fun cancel() { if (!showing) finish() }
    fun close() { closed = true; finish() }
}
