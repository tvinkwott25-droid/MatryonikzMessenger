package com.matrenikz.nearbyp2p;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.wifi.p2p.WifiP2pConfig;
import android.net.wifi.p2p.WifiP2pDevice;
import android.net.wifi.p2p.WifiP2pDeviceList;
import android.net.wifi.p2p.WifiP2pInfo;
import android.net.wifi.p2p.WifiP2pManager;
import android.os.Build;
import android.os.Looper;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "NearbyP2P", permissions = {
    @Permission(alias = "bluetoothScan", strings = { Manifest.permission.BLUETOOTH_SCAN }),
    @Permission(alias = "bluetoothConnect", strings = { Manifest.permission.BLUETOOTH_CONNECT }),
    @Permission(alias = "nearbyWifi", strings = { Manifest.permission.NEARBY_WIFI_DEVICES }),
    @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION })
})
public class NearbyP2PPlugin extends Plugin {
    private BluetoothAdapter bluetoothAdapter;
    private WifiP2pManager wifiManager;
    private WifiP2pManager.Channel wifiChannel;
    private BroadcastReceiver bluetoothReceiver;
    private BroadcastReceiver wifiReceiver;
    private boolean bluetoothReceiverRegistered;
    private boolean wifiReceiverRegistered;

    @PluginMethod
    public void requestNearbyPermissions(PluginCall call) {
        List<String> aliases = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            aliases.add("bluetoothScan");
            aliases.add("bluetoothConnect");
        }
        if (Build.VERSION.SDK_INT >= 33) aliases.add("nearbyWifi");
        else aliases.add("location");
        requestPermissionForAliases(aliases.toArray(new String[0]), call, "permissionsCallback");
    }

    @PluginMethod
    public void requestBluetoothPermissions(PluginCall call) {
        String[] aliases = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            ? new String[] { "bluetoothScan", "bluetoothConnect" } : new String[] { "location" };
        requestPermissionForAliases(aliases, call, "bluetoothPermissionsCallback");
    }

    @PluginMethod
    public void requestWifiPermissions(PluginCall call) {
        String alias = Build.VERSION.SDK_INT >= 33 ? "nearbyWifi" : "location";
        requestPermissionForAlias(alias, call, "wifiPermissionsCallback");
    }

    @PermissionCallback
    private void bluetoothPermissionsCallback(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            ? getPermissionState("bluetoothScan") == PermissionState.GRANTED && getPermissionState("bluetoothConnect") == PermissionState.GRANTED
            : getPermissionState("location") == PermissionState.GRANTED;
        JSArray missing = new JSArray();
        if (!granted) missing.put(Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? "BLUETOOTH_SCAN/CONNECT" : "ACCESS_FINE_LOCATION");
        call.resolve(new JSObject().put("granted", granted).put("missing", missing));
    }

    @PermissionCallback
    private void wifiPermissionsCallback(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT >= 33
            ? getPermissionState("nearbyWifi") == PermissionState.GRANTED
            : getPermissionState("location") == PermissionState.GRANTED;
        JSArray missing = new JSArray();
        if (!granted) missing.put(Build.VERSION.SDK_INT >= 33 ? "NEARBY_WIFI_DEVICES" : "ACCESS_FINE_LOCATION");
        call.resolve(new JSObject().put("granted", granted).put("missing", missing));
    }

    @PermissionCallback
    private void permissionsCallback(PluginCall call) {
        boolean granted = true;
        JSArray missing = new JSArray();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (getPermissionState("bluetoothScan") != PermissionState.GRANTED) { granted = false; missing.put("BLUETOOTH_SCAN"); }
            if (getPermissionState("bluetoothConnect") != PermissionState.GRANTED) { granted = false; missing.put("BLUETOOTH_CONNECT"); }
        }
        if (Build.VERSION.SDK_INT >= 33) {
            if (getPermissionState("nearbyWifi") != PermissionState.GRANTED) { granted = false; missing.put("NEARBY_WIFI_DEVICES"); }
        } else if (getPermissionState("location") != PermissionState.GRANTED) {
            granted = false; missing.put("ACCESS_FINE_LOCATION");
        }
        JSObject result = new JSObject(); result.put("granted", granted); result.put("missing", missing); call.resolve(result);
    }

    @PluginMethod
    public void startBluetoothDiscovery(PluginCall call) {
        if (!hasBluetoothPermissions()) { call.reject("Нет разрешений Bluetooth"); return; }
        try {
            bluetoothAdapter = BluetoothAdapter.getDefaultAdapter();
            if (bluetoothAdapter == null) { call.reject("Bluetooth не поддерживается"); return; }
            if (!bluetoothAdapter.isEnabled()) { call.reject("Сначала включите Bluetooth в настройках Android"); return; }
            registerBluetoothReceiver();
            if (bluetoothAdapter.isDiscovering()) bluetoothAdapter.cancelDiscovery();
            if (!bluetoothAdapter.startDiscovery()) { call.reject("Android не запустил Bluetooth discovery"); return; }
            emitState("bluetooth", "discovering"); call.resolve(new JSObject().put("started", true));
        } catch (SecurityException e) { call.reject("Нет разрешения Bluetooth", e); }
    }

    private void registerBluetoothReceiver() {
        if (bluetoothReceiverRegistered) return;
        bluetoothReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                if (BluetoothDevice.ACTION_FOUND.equals(intent.getAction())) {
                    BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                    if (device == null) return;
                    try {
                        JSObject item = new JSObject(); item.put("id", device.getAddress()); item.put("address", device.getAddress());
                        item.put("name", device.getName() == null ? "Bluetooth device" : device.getName()); item.put("transport", "bluetooth");
                        notifyListeners("deviceFound", item);
                    } catch (SecurityException ignored) { }
                } else if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(intent.getAction())) emitState("bluetooth", "finished");
            }
        };
        IntentFilter filter = new IntentFilter(); filter.addAction(BluetoothDevice.ACTION_FOUND); filter.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
        if (Build.VERSION.SDK_INT >= 33) getContext().registerReceiver(bluetoothReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        else getContext().registerReceiver(bluetoothReceiver, filter);
        bluetoothReceiverRegistered = true;
    }

    @PluginMethod
    public void startWifiDirectDiscovery(PluginCall call) {
        if (!hasWifiPermissions()) { call.reject("Нет разрешений Wi-Fi Direct"); return; }
        wifiManager = (WifiP2pManager) getContext().getSystemService(Context.WIFI_P2P_SERVICE);
        if (wifiManager == null) { call.reject("Wi-Fi Direct не поддерживается"); return; }
        wifiChannel = wifiManager.initialize(getContext(), Looper.getMainLooper(), null);
        if (wifiChannel == null) { call.reject("Не удалось инициализировать Wi-Fi Direct"); return; }
        registerWifiReceiver();
        wifiManager.discoverPeers(wifiChannel, new WifiP2pManager.ActionListener() {
            @Override public void onSuccess() { emitState("wifi-direct", "discovering"); call.resolve(new JSObject().put("started", true)); }
            @Override public void onFailure(int reason) { emitState("wifi-direct", "start-failed"); call.reject("Wi-Fi Direct discovery failed, code=" + reason); }
        });
    }

    private void registerWifiReceiver() {
        if (wifiReceiverRegistered) return;
        wifiReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                if (WifiP2pManager.WIFI_P2P_PEERS_CHANGED_ACTION.equals(action) && wifiManager != null && wifiChannel != null) {
                    wifiManager.requestPeers(wifiChannel, new WifiP2pManager.PeerListListener() {
                        @Override public void onPeersAvailable(WifiP2pDeviceList peers) {
                            for (WifiP2pDevice device : peers.getDeviceList()) {
                                JSObject item = new JSObject(); item.put("id", device.deviceAddress); item.put("address", device.deviceAddress);
                                item.put("name", device.deviceName == null ? "Wi-Fi Direct device" : device.deviceName);
                                item.put("status", String.valueOf(device.status)); item.put("transport", "wifi-direct"); notifyListeners("deviceFound", item);
                            }
                        }
                    });
                } else if (WifiP2pManager.WIFI_P2P_CONNECTION_CHANGED_ACTION.equals(action) && wifiManager != null && wifiChannel != null) {
                    wifiManager.requestConnectionInfo(wifiChannel, new WifiP2pManager.ConnectionInfoListener() {
                        @Override public void onConnectionInfoAvailable(WifiP2pInfo info) {
                            JSObject state = new JSObject(); state.put("state", info.groupFormed ? "group-formed" : "disconnected");
                            if (info.groupOwnerAddress != null) state.put("groupOwnerAddress", info.groupOwnerAddress.getHostAddress());
                            notifyListeners("wifiConnection", state);
                        }
                    });
                }
            }
        };
        IntentFilter filter = new IntentFilter(); filter.addAction(WifiP2pManager.WIFI_P2P_PEERS_CHANGED_ACTION); filter.addAction(WifiP2pManager.WIFI_P2P_CONNECTION_CHANGED_ACTION);
        if (Build.VERSION.SDK_INT >= 33) getContext().registerReceiver(wifiReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        else getContext().registerReceiver(wifiReceiver, filter);
        wifiReceiverRegistered = true;
    }

    @PluginMethod
    public void connectWifiDirect(PluginCall call) {
        if (wifiManager == null || wifiChannel == null) { call.reject("Сначала запустите поиск Wi-Fi Direct"); return; }
        String address = call.getString("deviceAddress"); if (address == null || address.trim().isEmpty()) { call.reject("Не указан адрес устройства"); return; }
        WifiP2pConfig config = new WifiP2pConfig(); config.deviceAddress = address;
        wifiManager.connect(wifiChannel, config, new WifiP2pManager.ActionListener() {
            @Override public void onSuccess() { call.resolve(new JSObject().put("accepted", true)); }
            @Override public void onFailure(int reason) { call.reject("Не удалось начать Wi-Fi Direct connect, code=" + reason); }
        });
    }

    @PluginMethod
    public void stopDiscovery(PluginCall call) {
        try {
            if (bluetoothAdapter != null && bluetoothAdapter.isDiscovering()) bluetoothAdapter.cancelDiscovery();
            if (wifiManager != null && wifiChannel != null) wifiManager.stopPeerDiscovery(wifiChannel, null);
            emitState("bluetooth", "stopped"); emitState("wifi-direct", "stopped"); call.resolve();
        } catch (SecurityException e) { call.reject("Нет разрешения остановить поиск", e); }
    }

    private boolean hasBluetoothPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return getPermissionState("bluetoothScan") == PermissionState.GRANTED && getPermissionState("bluetoothConnect") == PermissionState.GRANTED;
        return getPermissionState("location") == PermissionState.GRANTED;
    }
    private boolean hasWifiPermissions() {
        if (Build.VERSION.SDK_INT >= 33) return getPermissionState("nearbyWifi") == PermissionState.GRANTED;
        return getPermissionState("location") == PermissionState.GRANTED;
    }
    private void emitState(String transport, String state) {
        JSObject value = new JSObject(); value.put("transport", transport); value.put("state", state); notifyListeners("discoveryState", value);
    }
    @Override protected void handleOnDestroy() {
        try {
            if (bluetoothAdapter != null && bluetoothAdapter.isDiscovering()) bluetoothAdapter.cancelDiscovery();
            if (bluetoothReceiverRegistered) getContext().unregisterReceiver(bluetoothReceiver);
            if (wifiReceiverRegistered) getContext().unregisterReceiver(wifiReceiver);
        } catch (Exception ignored) { }
        bluetoothReceiverRegistered = false; wifiReceiverRegistered = false; super.handleOnDestroy();
    }
}
