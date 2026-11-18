package books.better.studies

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import com.meta.spatial.core.Entity
import com.meta.spatial.core.Pose
import com.meta.spatial.core.Quaternion
import com.meta.spatial.core.SpatialFeature
import com.meta.spatial.core.Vector3
import com.meta.spatial.runtime.ReferenceSpace
import com.meta.spatial.runtime.SessionState
import com.meta.spatial.toolkit.AppSystemActivity
import com.meta.spatial.toolkit.DpDisplayOptions
import com.meta.spatial.toolkit.PanelRegistration
import com.meta.spatial.toolkit.PanelStyleOptions
import com.meta.spatial.toolkit.QuadShapeOptions
import com.meta.spatial.toolkit.Transform
import com.meta.spatial.toolkit.UIPanelSettings
import com.meta.spatial.toolkit.ViewPanelRegistration
import com.meta.spatial.toolkit.createPanelEntity
import com.meta.spatial.vr.VRFeature
import org.json.JSONObject

// Each visible surface has its own physical extent and ISDK hit plane.
private enum class Surface(val panelId: Int, val width: Float, val height: Float, val pixels: Int) {
    FOLIO(R.id.folio, .48f, .27f, 960),
    PLATE(R.id.plate, 1.5f, .84375f, 1280),
    RAIL(R.id.rail, .78f, .1365f, 780),
    PLACES(R.id.places, .78f, .27924f, 780),
    SHEET(R.id.sheet, .72f, .405f, 720),
    ANNOTATION(R.id.annotation, .54f, .392f, 540);

    fun pose(atBook: Boolean, annotation: Pose?): Pose = when (this) {
        FOLIO -> Pose(Vector3(0f, -.12f, .60f), Quaternion(28f, 0f, 0f))
        PLATE -> Pose(Vector3(0f, .255f, 2f))
        RAIL -> Pose(Vector3(0f, if (atBook) .19f else -.26f, 1.4f))
        PLACES -> Pose(Vector3(0f, -.18863f, 1.4f))
        SHEET -> Pose(Vector3(0f, -.145f, 1.4f))
        ANNOTATION -> requireNotNull(annotation)
    }
}

class StudyActivity : AppSystemActivity() {
    private val entities = mutableMapOf<Surface, Entity>()
    private val views = mutableMapOf<Entity, WebView>()
    private var atBook = true
    private var expanded = false
    private var revision = 0
    private var state: JSONObject? = null
    private var acceptingInput = false
    private var immersiveReady = false
    private var focused = false
    private var sceneReady = false
    private var seat = Pose()

    override fun registerFeatures(): List<SpatialFeature> = listOf(VRFeature(this))

    override fun registerPanels(): List<PanelRegistration> = Surface.entries.map { surface ->
        ViewPanelRegistration(
            surface.panelId,
            dynamicViewCreator = { entity, context -> makeView(context, entity, surface) },
            settingsCreator = {
                UIPanelSettings(
                    shape = QuadShapeOptions(width = surface.width, height = surface.height),
                    display = DpDisplayOptions(surface.pixels.toFloat(), surface.pixels * surface.height / surface.width),
                    style = PanelStyleOptions(themeResourceId = R.style.StudyPanel),
                )
            },
        )
    }

    override fun onSceneReady() {
        super.onSceneReady()
        scene.setReferenceSpace(ReferenceSpace.LOCAL)
        scene.enablePassthrough(true)
        sceneReady = true
        alignToSeat()
    }

    private fun alignToSeat() {
        val viewer = scene.getViewerPose()
        val forward = viewer.q * Vector3.Forward
        val yaw = Math.toDegrees(kotlin.math.atan2(forward.x.toDouble(), forward.z.toDouble())).toFloat()
        seat = Pose(viewer.t, Quaternion(0f, yaw, 0f))
        arrange()
    }

    private fun arrange() {
        if (!sceneReady) return
        val current = state
        val controls = when {
            expanded -> Surface.SHEET
            current != null && !current.optBoolean("hidden") && current.optString("step") == "friends" &&
                !current.isNull("filter") -> Surface.PLACES
            else -> Surface.RAIL
        }
        val work = if (atBook) Surface.FOLIO else Surface.PLATE
        val notePose = state?.optJSONObject("annotationPose")?.let { point ->
            Pose(
                Vector3(point.getDouble("x").toFloat(), point.getDouble("y").toFloat(), point.getDouble("z").toFloat()),
                Quaternion(0f, point.getDouble("yaw").toFloat(), 0f),
            )
        }
        val wanted = buildSet {
            add(controls)
            if (state?.optBoolean("menu") != true) {
                add(work)
                if (notePose != null) add(Surface.ANNOTATION)
            }
        }
        for (surface in entities.keys.toList() - wanted) {
            val old = entities.remove(surface) ?: continue
            views.remove(old)?.let(::releaseView)
            old.destroy()
        }
        for (surface in wanted) {
            val transform = Transform(seat * surface.pose(atBook, notePose))
            val entity = entities[surface]
            if (entity == null) {
                entities[surface] = Entity.createPanelEntity(surface.panelId, transform)
            } else {
                entity.setComponent(transform)
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun makeView(context: Context, entity: Entity, surface: Surface): FrameLayout {
        val frame = FrameLayout(context)
        val view = WebView(context)
        frame.addView(view)
        views[entity] = view
        view.setBackgroundColor(Color.TRANSPARENT)
        view.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false  // Packaged android_asset URLs remain available.
            allowContentAccess = false
            blockNetworkLoads = true
        }
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
            override fun onPageFinished(view: WebView, url: String) {
                if (views[entity] === view) publish(view)
            }
        }
        view.addJavascriptInterface(StudyBridge(entity), "StudyHost")
        val role = when (surface) {
            Surface.FOLIO, Surface.PLATE -> "work"
            Surface.RAIL, Surface.PLACES, Surface.SHEET -> "controls"
            Surface.ANNOTATION -> "annotation"
        }
        view.loadUrl("file:///android_asset/panel.html#" + role)
        return frame
    }

    private fun releaseView(view: WebView) {
        view.removeJavascriptInterface("StudyHost")
        view.stopLoading()
        (view.parent as? ViewGroup)?.removeView(view)
        view.destroy()
    }

    // All surfaces propose changes from the revision they displayed. Only one
    // proposal can win, including when the two hands select different panels.
    private inner class StudyBridge(private val owner: Entity) {
        @JavascriptInterface
        fun change(expected: Int, next: String, folio: Boolean, sheet: Boolean) = runOnUiThread {
            if (!acceptingInput || expected != revision || owner !in entities.values) return@runOnUiThread
            state = JSONObject(next)
            revision++
            atBook = folio
            expanded = sheet
            arrange()
            views.values.forEach(::publish)
        }

        @JavascriptInterface
        fun finishStudy(expected: Int) = runOnUiThread {
            if (acceptingInput && expected == revision && owner in entities.values) finish()
        }
    }

    private fun publish(view: WebView) {
        view.evaluateJavascript("window.receiveStudy?.($revision, $state, $acceptingInput)", null)
    }

    private fun setInput(active: Boolean) {
        acceptingInput = active
        revision++
        views.values.forEach(::publish)
    }

    override fun onVRReady() {
        super.onVRReady()
        immersiveReady = true
        setInput(focused)
    }

    override fun onVRPause() {
        immersiveReady = false
        setInput(false)
        super.onVRPause()
    }

    override fun onSessionStateChanged(state: SessionState) {
        super.onSessionStateChanged(state)
        runOnUiThread {
            focused = state == SessionState.FOCUSED
            if (acceptingInput != (immersiveReady && focused)) setInput(immersiveReady && focused)
        }
    }

    override fun onRecenter(isUserInitiated: Boolean) {
        super.onRecenter(isUserInitiated)
        if (sceneReady) {
            setInput(acceptingInput)
            alignToSeat()
        }
    }

    override fun onSpatialShutdown() {
        sceneReady = false
        acceptingInput = false
        immersiveReady = false
        focused = false
        views.values.forEach(::releaseView)
        views.clear()
        entities.clear()
        super.onSpatialShutdown()
    }
}
