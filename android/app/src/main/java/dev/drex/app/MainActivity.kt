package dev.drex.app

import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalance
import androidx.compose.material.icons.outlined.Commit
import androidx.compose.material.icons.outlined.IosShare
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import dev.drex.app.model.Direction
import dev.drex.app.ui.accounts.AccountsScreen
import dev.drex.app.ui.accounts.ConnectAccountScreen
import dev.drex.app.ui.detail.DetailScreen
import dev.drex.app.ui.export.ExportScreen
import dev.drex.app.ui.onboarding.OnboardingScreen
import dev.drex.app.ui.reveal.RevealScreen
import dev.drex.app.ui.settings.SettingsScreen
import dev.drex.app.ui.theme.DrexTheme
import dev.drex.app.ui.timeline.TimelineScreen
import dev.drex.app.ui.unconfirmed.UnconfirmedScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContent { DrexTheme { DrexNav() } }
    }
}

private object Routes {
    const val ONBOARDING = "onboarding"
    const val HISTORY = "history"
    const val ACCOUNTS = "accounts"
    const val EXPORT = "export"
    const val SETTINGS = "settings"
    const val DETAIL = "detail/{id}"
    const val CONNECT = "connect"
    const val REVEAL = "reveal"
    const val UNCONFIRMED = "unconfirmed?accountId={accountId}&direction={direction}"

    fun detail(id: String) = "detail/$id"
    fun unconfirmed(accountId: String?, direction: Direction?) =
        "unconfirmed?accountId=${Uri.encode(accountId.orEmpty())}&direction=${Uri.encode(direction?.wire.orEmpty())}"
}

private data class Tab(val route: String, val label: Int, val icon: ImageVector)

private val tabs = listOf(
    Tab(Routes.HISTORY, R.string.tab_history, Icons.Outlined.Commit),
    Tab(Routes.ACCOUNTS, R.string.tab_accounts, Icons.Outlined.AccountBalance),
    Tab(Routes.EXPORT, R.string.tab_export, Icons.Outlined.IosShare),
    Tab(Routes.SETTINGS, R.string.tab_settings, Icons.Outlined.Settings),
)

@Composable
private fun DrexNav() {
    val nav = rememberNavController()
    val container = LocalContext.current.container
    val signedIn = container.repository.collectAsState().value != null
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route
    val showBar = tabs.any { it.route == route }

    // Signed out from anywhere (Settings, or "Sign in again" on a refused token): back to the start.
    LaunchedEffect(signedIn, route) {
        if (!signedIn && route != null && route != Routes.ONBOARDING) {
            nav.navigate(Routes.ONBOARDING) {
                popUpTo(0) { inclusive = true }
                launchSingleTop = true
            }
        }
    }

    Scaffold(
        // The outer scaffold only reserves the bottom bar; each screen applies the system bar insets itself.
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        bottomBar = {
            if (showBar) {
                NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainerLow) {
                    tabs.forEach { tab ->
                        NavigationBarItem(
                            selected = route == tab.route,
                            onClick = { nav.goTab(tab.route) },
                            icon = { Icon(tab.icon, contentDescription = null) },
                            label = { Text(stringResource(tab.label)) },
                        )
                    }
                }
            }
        },
    ) { padding ->
        // Each screen has its own top bar and handles the status bar; only the bottom bar's space is taken here.
        Box(Modifier.padding(bottom = padding.calculateBottomPadding()).consumeWindowInsets(padding)) {
            // Chosen once: signing in or out navigates explicitly instead of swapping the graph's start.
            val start = remember { if (signedIn) Routes.HISTORY else Routes.ONBOARDING }
            NavHost(nav, startDestination = start) {
                composable(Routes.ONBOARDING) {
                    OnboardingScreen(
                        onSignedIn = { nav.navigate(Routes.HISTORY) { popUpTo(0) { inclusive = true } } },
                        onOwnerCreated = { nav.navigate(Routes.REVEAL) { popUpTo(0) { inclusive = true } } },
                    )
                }
                composable(Routes.HISTORY) {
                    TimelineScreen(
                        onOpenEntry = { nav.navigate(Routes.detail(it)) },
                        onOpenUnconfirmed = { accountId, direction -> nav.navigate(Routes.unconfirmed(accountId, direction)) },
                    )
                }
                composable(Routes.ACCOUNTS) {
                    AccountsScreen(
                        onConnect = { nav.navigate(Routes.CONNECT) },
                        onReveal = { nav.navigate(Routes.REVEAL) },
                        onOpenUnconfirmed = { nav.navigate(Routes.unconfirmed(null, null)) },
                    )
                }
                composable(Routes.EXPORT) {
                    ExportScreen(
                        onReveal = { nav.navigate(Routes.REVEAL) },
                        onEditFilters = {
                            container.openFilters.value = true
                            nav.goTab(Routes.HISTORY)
                        },
                    )
                }
                composable(Routes.SETTINGS) {
                    SettingsScreen(onSignedOut = { nav.navigate(Routes.ONBOARDING) { popUpTo(0) { inclusive = true } } })
                }
                composable(Routes.DETAIL) { backStack ->
                    DetailScreen(
                        id = backStack.arguments?.getString("id").orEmpty(),
                        onBack = { nav.popBackStack() },
                        onOpenEntry = { nav.navigate(Routes.detail(it)) },
                    )
                }
                composable(Routes.CONNECT) {
                    ConnectAccountScreen(
                        onBack = { nav.popBackStack() },
                        onCreated = { nav.navigate(Routes.REVEAL) { popUpTo(Routes.CONNECT) { inclusive = true } } },
                    )
                }
                composable(Routes.REVEAL) {
                    RevealScreen(onDone = {
                        if (nav.previousBackStackEntry != null) nav.popBackStack()
                        else nav.navigate(Routes.HISTORY) { popUpTo(0) { inclusive = true } }
                    })
                }
                composable(Routes.UNCONFIRMED) { backStack ->
                    val accountId = backStack.arguments?.getString("accountId")?.takeIf { it.isNotEmpty() }
                    val direction = backStack.arguments?.getString("direction")?.let { wire -> Direction.entries.firstOrNull { it.wire == wire } }
                    UnconfirmedScreen(
                        onBack = { nav.popBackStack() },
                        onOpenEntry = { nav.navigate(Routes.detail(it)) },
                        initialAccountId = accountId,
                        initialDirection = direction,
                    )
                }
            }
        }
    }
}

private fun NavHostController.goTab(route: String) {
    navigate(route) {
        // History is the root of the signed-in back stack, whichever start the graph had.
        popUpTo(Routes.HISTORY) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}
