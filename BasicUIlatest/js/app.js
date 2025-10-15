(function () {
    var websocket;
    var defaultAddress = 'ws://192.168.1.5:8765';
    var accelerometerSensor;

    // Table buffer and threshold
    const TransferedData = 100;
    const NumberOfRows = 680;
    const table1 = [];
    const table2 = [];
    let sendcloud = false;
    let Table2IsEmpty = true;
    let Table1IsEmpty = true;
    let Table2IsFull = false;
    let Table1IsFull = false;

    let heartRate = 0;
    let sleep_status = '';
    let ax = 0, ay = 0, az = 0;

    function connectWebSocket(ipAddress) {
        websocket = new WebSocket('ws://' + ipAddress + ':8765');

        websocket.onopen = function () {
            console.log("WebSocket connected.");
            updateConnectionStatus(true);
            tizen.humanactivitymonitor.start('HRM', onchangedHR);
            tizen.humanactivitymonitor.start('SLEEP_MONITOR', onsuccessCB, onerrorCB);
            accelerometerSensor = tizen.sensorservice.getDefaultSensor('LINEAR_ACCELERATION');
            accelerometerSensor.start(accelerometer_onsuccessCB);
            startHeartbeat();
        };

        websocket.onerror = function (event) {
            console.error("WebSocket error:", event);
            updateConnectionStatus(false);
        };

        websocket.onclose = function () {
            console.log("WebSocket closed.");
            updateConnectionStatus(false);
        };
    }

    function sendWeb(data) {
        if (websocket && websocket.readyState === WebSocket.OPEN) {
            websocket.send(JSON.stringify(data));
        }
    }

    /******** Heart Rate ********/
    function onchangedHR(hrmInfo) {
        heartRate = hrmInfo.heartRate;
    }

    /******** Sleep ********/
    function onsuccessCB(sleepInfo) {
        sleep_status = sleepInfo.status;
    }

    function onerrorCB(error) {
        console.log('Sleep sensor error: ' + error.message);
    }

    /******** Accelerometer ********/
    function accelerometer_onsuccessCB() {
        console.log("Accelerometer started");
        setInterval(readAccelerometerData, 312);
    }

    function readAccelerometerData() {
        accelerometerSensor.getLinearAccelerationSensorData(accelerometer_onGetSuccessCB, accelerometer_onerrorCB);
    }

    function accelerometer_onGetSuccessCB(sensorData) {
        ax = sensorData.x.toFixed(2);
        ay = sensorData.y.toFixed(2);
        az = sensorData.z.toFixed(2);
        accelerometerSensor.setChangeListener(accelerometer_onchangedCB);
    }

    function accelerometer_onchangedCB(sensorData) {
        ax = sensorData.x.toFixed(2);
        ay = sensorData.y.toFixed(2);
        az = sensorData.z.toFixed(2);

        const Acceleration1 = { ax, ay, az };
        const Data = { HeartRate1: heartRate, Sleep_status: sleep_status, Acceleration1 };

        // Send immediately if threshold exceeded
        if (Math.abs(ax) > 1 || Math.abs(ay) > 1 || Math.abs(az) > 1) {
            sendcloud = true;
        }

        ManageTables(table1, table2, Acceleration1, sendcloud);
    }

    function accelerometer_onerrorCB(error) {
        console.log("Accelerometer error: " + error.message);
    }

    /******** Table buffer management ********/
    function ManageTables(table1, table2, data, send_cloud) {
        let i = table1.length;
        let j = table2.length;

        if (!Table1IsFull) {
            if (Table1IsEmpty && Table2IsFull) {
                table1.push(...table2.slice(-TransferedData));
                Table1IsEmpty = false;
            }

            if (i < NumberOfRows) table1.push(data);

            if (i === NumberOfRows && send_cloud) {
                sendWeb({ table: table1, HeartRate1: heartRate, Sleep_status: sleep_status });
                send_cloud = false;
                Table1IsFull = true;
                table2.length = 0;
                Table2IsFull = false;
                Table2IsEmpty = true;
            }
        } else {
            if (!Table2IsFull) {
                if (Table2IsEmpty && Table1IsFull) {
                    table2.push(...table1.slice(-TransferedData));
                    Table2IsEmpty = false;
                }

                if (j < NumberOfRows) table2.push(data);

                if (j === NumberOfRows && send_cloud) {
                    sendWeb({ table: table2, HeartRate1: heartRate, Sleep_status: sleep_status });
                    send_cloud = false;
                    Table2IsFull = true;
                    table1.length = 0;
                    Table1IsFull = false;
                    Table1IsEmpty = true;
                }
            }
        }
    }

    /******** Heartbeat every 30 seconds ********/
    function startHeartbeat() {
        setInterval(() => {
            const Acceleration1 = { ax, ay, az };
            sendWeb({ HeartRate1: heartRate, Sleep_status: sleep_status, Acceleration1 });
        }, 30000);
    }

    /******** Connect buttons ********/
    document.getElementById('connectBtn').addEventListener('click', function () {
        const ip = document.getElementById('ipAddress').value.trim();
        if (ip) connectWebSocket(ip);
    });
    document.getElementById('defaultIpBtn').addEventListener('click', function () {
        connectWebSocket(defaultAddress.replace('ws://', '').replace(':8765', ''));
    });

})();
