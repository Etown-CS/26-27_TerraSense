import pandas as pd
import joblib
from pathlib import Path
from xgboost import XGBClassifier
from sklearn.model_selection import train_test_split

def make_baseline_features(df):
    df["Year"] = df.index.year
    df["Month"] = df.index.month
    df["Hour"] = df.index.hour
    df["Minute"] = df.index.minute
    df.drop("Time", axis=1, inplace=True)
    return df

# We are using the sample dataset since we don't have enough watering points to create a reliable model
dataset_path = Path(__file__).with_name("Edge_IoT_Predictive_Irrigation_Dataset.xlsx")
df = pd.read_excel(dataset_path)

# Rename the columns to match our Firestore database
df.rename(columns={"Timestamp": "ts",
                   "Temperature_C": "temp_c",
                   "Soil_Moisture_pct": "soil_pct",
                   "Light_Intensity": "lux",
                   "Humidity_pct": "humidity"}, inplace=True)

df["ts"] = pd.to_datetime(df["ts"], errors="coerce")
df = df.set_index("ts")

df = make_baseline_features(df)
df["Prev_30min_temp"] = df["temp_c"].shift(1).fillna(0)
df["Prev_30min_humidity"] = df["humidity"].shift(1).fillna(0)
df["Prev_30min_soil"] = df["soil_pct"].shift(1).fillna(0)
df["Prev_30min_lux"] = df["lux"].shift(1).fillna(0)
df["Prev_30min_Pump_Status"] = df["Pump_Status"].shift(1).fillna(0)

X = df.drop('Pump_Status', axis=1)
y = df['Pump_Status']
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.3, random_state=101, stratify=y)
neg, pos = (y_train == 0).sum(), (y_train == 1).sum()
params = {
    'objective':'binary:logistic',
    'max_depth':4,
    'learning_rate':0.1,
    'n_estimators':100,
    'alpha':10,
    'scale_pos_weight': neg/pos
}
xgb_model = XGBClassifier(**params)
xgb_model.fit(X_train, y_train)

# Export the model using joblib
model_path = Path(__file__).with_name("model.joblib")
joblib.dump(xgb_model, model_path)
print(f"Model saved to: {model_path.resolve()}")