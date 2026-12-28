#pragma once
/**
 * @file AudioGraph.h
 * @brief Dynamic audio graph builder from a patch's connection list.
 *
 * @details
 * When a patch is activated, `AudioGraph::build()` iterates every entry in
 * the `connections` array of the patch JSON.  For each connection where both
 * the source module and the destination module are `AudioModule`
 * instances **and** both report a valid audio port for their respective port
 * ids, `AudioGraph` creates one `AudioConnection` and stores it in an owned
 * `vector`.
 *
 * Connections that cannot be mapped to audio (e.g. CV-to-CV, gate-to-gate,
 * or connections that reference an uninstantiated or non-audio module) are
 * silently skipped and counted in `skippedCount()`.
 *
 * **Lifetime:** `AudioConnection` registers itself with the Teensy Audio
 * system in its constructor and deregisters in its destructor.  Calling
 * `tearDown()` (or calling `build()` again) destroys all owned connections,
 * safely tearing down the previous audio graph.
 *
 * **Fan-in (meer kabels op één ingang).** De Teensy-audiobibliotheek staat
 * één verbinding per bestemmingsingang toe; een tweede `AudioConnection` op
 * een bezette ingang doet stil niets, dus van acht stemmen rechtstreeks op
 * OUT klonk alleen de eerste — terwijl de simulator ze optelt. Daarom
 * groepeert `build()` de kabels per (bestemmingsstream, kanaal) en zet bij
 * meer dan één bron een verborgen `AudioMixer4` (gain 1, dus sommeren zoals
 * de sim) ertussen, bij meer dan vier bronnen een cascade. De mixers zijn
 * zelf `AudioStream`s en mogen dus nooit worden vernietigd (zie de
 * retire-pool in ProjectRuntime): ze leven in een pool die over rebuilds
 * heen blijft en per patch opnieuw wordt uitgedeeld.
 *
 * **Thread safety:** `build()` and `tearDown()` wrap graph mutations in
 * `AudioNoInterrupts()` / `AudioInterrupts()`.
 */

#include "AudioModule.h"
#include <ArduinoJson.h>
#include <Audio.h>
#include <memory>
#include <string>
#include <unordered_map>
#include <vector>

#include "mb/runtime/Module.h"
#include "mb/runtime/Morph.h"

namespace mmb_link {

/** @brief Builds and owns the dynamic `AudioConnection` objects for one patch. */
class AudioGraph {
public:
    /**
     * @brief Tear down the previous graph then build a new one from the patch JSON.
     *
     * Iterates `patch["connections"]` and creates one `AudioConnection` for
     * every entry where both endpoints resolve to a valid `AudioPort`.
     * Non-audio connections (CV–CV, gate, missing modules) are skipped.
     *
     * @param patch      The active patch JSON object (must have a `connections` array).
     * @param instances  Live module instances from `ProjectRuntime::instances()`.
     */
    void build(
        JsonObjectConst patch,
        const std::unordered_map<std::string,
                                 std::unique_ptr<mb::runtime::Module>>& instances);

    /** @brief Destroy all active `AudioConnection` objects. */
    void tearDown();

    /** @brief Number of `AudioConnection` objects currently active. */
    int wiredCount()   const { return wired_; }

    /** @brief Number of patch connections skipped (non-audio or unresolved). */
    int skippedCount() const { return skipped_; }

    /** @brief Verborgen fan-in-mixers in gebruik door de huidige patch. */
    int mixersInUse() const { return mixersUsed_; }

    /**
     * @brief Zet de gewogen kabels van een morph-patch op stand @p t (FW-MORPH-1).
     *
     * Een kabel met `"morph": "a"|"b"|"as"|"bs"|"ax"|"bx"` in de config loopt
     * altijd via een mixer-ingang, ook als hij de enige bron op zijn ingang
     * is; hier krijgt die ingang zijn gewicht. Alleen een gain schrijven:
     * geen verbindingen maken of breken, dus veilig vanuit de CV-tik.
     */
    void setMorph(float t);

    /** @brief Aantal gewogen audiokabels in de huidige patch. */
    int weightedCount() const { return static_cast<int>(weighted_.size()); }

private:
    /** Eén bestemmingsingang met alle bronnen die erop zitten. */
    struct Src {
        AudioPort port;
        mb::runtime::morph::Kind kind = mb::runtime::morph::Kind::None;
        float weight = 1.0f;     ///< begingewicht (`attenuation` uit de config)
    };
    struct FanIn {
        AudioPort dst;
        std::vector<Src> srcs;
    };
    /** Eén gewogen kabel: de mixer-ingang waar zijn gewicht op staat. */
    struct Weighted {
        AudioMixer4* mixer;
        unsigned char channel;
        mb::runtime::morph::Kind kind;
    };

    /** Een mixer uit de pool (of een nieuwe), alle vier de gains op 1. */
    AudioMixer4& takeMixer();
    /** Eén `AudioConnection` maken en bewaren. */
    void connect(const AudioPort& src, AudioStream& dst, unsigned char dstCh);
    /** Een bron op een mixer-ingang, met zijn gewicht als hij gewogen is. */
    void connectToMixer(const Src& src, AudioMixer4& mixer, unsigned char ch);

    std::vector<std::unique_ptr<AudioConnection>> conns_;
    /** Nooit vernietigd (AudioStream-lifetime); hergebruikt per rebuild. */
    std::vector<std::unique_ptr<AudioMixer4>> mixers_;
    std::vector<Weighted> weighted_;
    int mixersUsed_ = 0;
    int wired_   = 0;
    int skipped_ = 0;
};

}  // namespace mmb_link
