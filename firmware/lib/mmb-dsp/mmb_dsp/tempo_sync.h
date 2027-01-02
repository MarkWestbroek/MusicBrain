#pragma once
// Tempo-sync voor een vertraging: de tijd als nootwaarde van een tempo.
//
// Het tempo komt van de Tempo-knop (bpm per kwartnoot), of van een tel op een
// klokingang: twee stijgende flanken binnen 0,2 tot 3 s geven het tempo (tap
// tempo met een pad, of een doorlopende klok van één puls per tel). Draaien
// aan de knop wint weer van een eerdere tik.
//
// Header-only, geen allocatie. Gedeeld door firmware en wasm.

namespace mmb_dsp {

class TempoSync {
public:
    /** 0 = uit; daarna oplopend in lengte. */
    static constexpr int kDivisions = 9;
    /** Lengte in kwartnoten: 1/16, 1/8T, 1/8, 1/4T, 1/8., 1/4, 1/4., 1/2. */
    static float beats(int division) {
        static constexpr float kBeats[kDivisions] = {0.0f, 0.25f, 1.0f / 3.0f, 0.5f, 2.0f / 3.0f, 0.75f, 1.0f, 1.5f, 2.0f};
        return kBeats[division < 0 ? 0 : (division >= kDivisions ? kDivisions - 1 : division)];
    }
    static constexpr float kMinBpm = 20.0f, kMaxBpm = 300.0f;

    void setDivision(int division) { division_ = division < 0 ? 0 : (division >= kDivisions ? kDivisions - 1 : division); }
    /** De knop: wist een getikt tempo. */
    void setTempo(float bpm) {
        if (!(bpm == bpm)) return;
        tempo_ = bpm < kMinBpm ? kMinBpm : (bpm > kMaxBpm ? kMaxBpm : bpm);
        tapped_ = 0.0f;
    }
    /**
     * De klokingang op tijdstip `now` (seconden, oplopend). Geeft true als een
     * flank het tempo veranderde.
     */
    bool gate(bool high, double now) {
        bool changed = false;
        if (high && !last_) {
            if (haveEdge_) {
                const double dt = now - lastEdge_;
                if (dt >= 60.0 / kMaxBpm && dt <= 60.0 / kMinBpm) { tapped_ = static_cast<float>(60.0 / dt); changed = true; }
            }
            lastEdge_ = now; haveEdge_ = true;
        }
        last_ = high;
        return changed;
    }

    bool active() const { return division_ > 0; }
    int division() const { return division_; }
    float bpm() const { return tapped_ > 0.0f ? tapped_ : tempo_; }
    /** De vertragingstijd in seconden (alleen zinvol als active()). */
    float seconds() const { return 60.0f / bpm() * beats(division_); }
    /**
     * Zoals seconds(), maar past de nootwaarde niet op een band van `longest`
     * seconden, dan de helft (of een kwart) ervan: de echo blijft in de maat.
     */
    float secondsWithin(float longest) const {
        float s = seconds();
        for (int k = 0; k < 4 && s > longest; ++k) s *= 0.5f;
        return s;
    }

private:
    int division_ = 0;
    float tempo_ = 120.0f, tapped_ = 0.0f;
    bool last_ = false, haveEdge_ = false;
    double lastEdge_ = 0.0;
};

}  // namespace mmb_dsp
