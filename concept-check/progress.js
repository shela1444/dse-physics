(function () {
    "use strict";

    const auth = window.ConceptCheckAuth;
    const content = document.getElementById("progress-content");
    const subtitle = document.getElementById("progress-subtitle");

    if (!auth || !content) return;

    let refreshToken = 0;

    function formatDate(value) {
        if (!value) return "No attempts yet";
        try {
            return new Intl.DateTimeFormat("en-HK", {
                year: "numeric",
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            }).format(new Date(value));
        } catch {
            return "Recently";
        }
    }

    function showMessage(message, withLink) {
        content.replaceChildren();
        const box = document.createElement("div");
        box.className = "progress-empty";

        const text = document.createElement("span");
        text.textContent = message;
        box.append(text);

        if (withLink) {
            const link = document.createElement("a");
            link.href = auth.loginUrl({ next: window.location.pathname + window.location.search });
            link.textContent = "Sign in";
            box.append(link);
        }

        content.append(box);
        subtitle.textContent = "Only account-synced attempts are shown here.";
    }

    const TOPIC_KEYS = ["kinematics", "force", "energy", "momentum"];

    function emptyTopicStats() {
        return TOPIC_KEYS.reduce((stats, topic) => {
            stats[topic] = {
                attempts: 0,
                best: null,
                latest: null,
                lastAt: null
            };
            return stats;
        }, {});
    }

    function aggregateAttempts(attempts) {
        const stats = emptyTopicStats();

        attempts.forEach((attempt) => {
            if (!stats[attempt.topic]) return;
            const topicStats = stats[attempt.topic];
            topicStats.attempts += 1;
            topicStats.best = topicStats.best === null
                ? attempt.score
                : Math.max(topicStats.best, attempt.score);

            const completedAt = attempt.completed_at ? new Date(attempt.completed_at) : null;
            if (!topicStats.lastAt || (completedAt && completedAt > new Date(topicStats.lastAt))) {
                topicStats.latest = attempt.score;
                topicStats.lastAt = attempt.completed_at;
            }
        });

        return stats;
    }

    function topicCard(topic, label, best, latest, attempts, lastAt) {
        const card = document.createElement("article");
        card.className = "progress-card" +
            (topic === "force" ? " force" :
                topic === "energy" ? " energy" :
                    topic === "momentum" ? " momentum" : "");

        const head = document.createElement("div");
        head.className = "progress-card-head";

        const title = document.createElement("strong");
        title.textContent = label;

        const bestWrap = document.createElement("span");
        bestWrap.className = "progress-best";
        bestWrap.textContent = best === null || best === undefined ? "—" : best + "/10";
        const bestSmall = document.createElement("small");
        bestSmall.textContent = " best";
        bestWrap.append(bestSmall);

        head.append(title, bestWrap);

        const meta = document.createElement("div");
        meta.className = "progress-meta";
        const latestText = latest === null || latest === undefined ? "—" : latest + "/10";
        const attemptText = (attempts || 0) + (attempts === 1 ? " attempt" : " attempts");
        const latestSpan = document.createElement("span");
        latestSpan.textContent = "Latest: " + latestText;
        const attemptsSpan = document.createElement("span");
        attemptsSpan.textContent = attemptText;
        meta.append(latestSpan, attemptsSpan);

        const date = document.createElement("div");
        date.className = "progress-meta";
        const dateSpan = document.createElement("span");
        dateSpan.textContent = lastAt ? "Last: " + formatDate(lastAt) : "Not attempted yet";
        date.append(dateSpan);

        card.append(head, meta, date);
        return card;
    }

    async function refresh() {
        const token = ++refreshToken;
        subtitle.textContent = "Checking your account progress...";
        content.innerHTML = '<p class="progress-loading">Checking your account progress...</p>';

        try {
            await auth.init();
            const context = await auth.getContext();

            if (token !== refreshToken) return;

            if (!context || !context.profile) {
                showMessage("Sign in to save quiz results and see your best scores.", true);
                return;
            }

            if (context.profile.role === "teacher") {
                subtitle.textContent = "Teacher accounts use the class dashboard.";
                content.replaceChildren();
                const box = document.createElement("div");
                box.className = "progress-empty";
                const text = document.createElement("span");
                text.textContent = "Open the teacher dashboard to view class progress.";
                const link = document.createElement("a");
                link.href = "teacher.html";
                link.textContent = "Open dashboard";
                box.append(text, link);
                content.append(box);
                return;
            }

            const activeClassId = auth.activeClassFor(context);
            if (!activeClassId) {
                showMessage("No class membership was found for this account. Ask your teacher to add you to a class.", false);
                return;
            }

            const [attemptResult, classResult] = await Promise.all([
                auth.client
                    .from("concept_check_attempts")
                    .select("topic, score, completed_at")
                    .eq("user_id", context.user.id)
                    .eq("class_id", activeClassId)
                    .order("completed_at", { ascending: false }),
                auth.client
                    .from("concept_check_classes")
                    .select("name")
                    .eq("id", activeClassId)
                    .maybeSingle()
            ]);

            if (token !== refreshToken) return;

            if (attemptResult.error) {
                showMessage("Could not load saved progress right now.", false);
                return;
            }

            const stats = aggregateAttempts(attemptResult.data || []);
            const className = classResult.data && classResult.data.name;

            subtitle.textContent = (className ? className + " · " : "") +
                "Only account-synced attempts are shown here.";

            const grid = document.createElement("div");
            grid.className = "progress-grid";
            grid.append(
                topicCard(
                    "kinematics",
                    "Kinematics",
                    stats.kinematics.best,
                    stats.kinematics.latest,
                    stats.kinematics.attempts,
                    stats.kinematics.lastAt
                ),
                topicCard(
                    "force",
                    "Force and Motion",
                    stats.force.best,
                    stats.force.latest,
                    stats.force.attempts,
                    stats.force.lastAt
                ),
                topicCard(
                    "energy",
                    "Energy and Motion",
                    stats.energy.best,
                    stats.energy.latest,
                    stats.energy.attempts,
                    stats.energy.lastAt
                ),
                topicCard(
                    "momentum",
                    "Momentum",
                    stats.momentum.best,
                    stats.momentum.latest,
                    stats.momentum.attempts,
                    stats.momentum.lastAt
                )
            );

            content.replaceChildren(grid);
        } catch (error) {
            if (token !== refreshToken) return;
            showMessage("Could not check your account progress. Please sign in again.", true);
        }
    }

    auth.init().then(refresh).catch(() => {
        showMessage("Sign in to save quiz results and see your best scores.", true);
    });

    auth.client.auth.onAuthStateChange(() => {
        setTimeout(refresh, 0);
    });
})();
