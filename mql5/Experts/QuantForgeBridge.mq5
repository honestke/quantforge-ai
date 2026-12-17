//+------------------------------------------------------------------+
//|                                             QuantForgeBridge.mq5 |
//|  Connects this MetaTrader 5 terminal to QuantForge AI.           |
//|                                                                  |
//|  The EA reports account state to the QuantForge bridge and runs  |
//|  the trading instructions you authorised in QuantForge. Your     |
//|  broker login and password never leave this terminal.            |
//|                                                                  |
//|  It cannot withdraw, deposit or transfer funds: MQL5 has no      |
//|  function for that, and this EA has no code path for it.         |
//|                                                                  |
//|  Setup: see docs/MT5_BRIDGE.md                                   |
//+------------------------------------------------------------------+
#property copyright   "QuantForge AI"
#property version     "1.00"
#property description "Links this MT5 account to QuantForge AI. Reports balances and positions and executes only instructions you authorise in QuantForge."

#include <Trade\Trade.mqh>

//--- inputs
input string InpBridgeUrl          = "https://bridge.example.com"; // Bridge URL (also add it to Tools > Options > Expert Advisors > Allow WebRequest)
input string InpPairingCode        = "";        // Pairing code from QuantForge (needed for the first run only)
input int    InpSyncSeconds        = 2;         // Sync interval, seconds
input bool   InpTradingEnabled     = true;      // Allow QuantForge to trade (false = report only)
input double InpMaxLots            = 1.0;       // Local limit: max lots per order
input string InpAllowedSymbols     = "";        // Local limit: allowed symbols, comma separated (empty = all)
input bool   InpManageAllPositions = false;     // Allow modify/close of positions not opened by QuantForge
input string InpSymbolSuffix       = "";        // Broker symbol suffix, e.g. ".m" or "-ECN"
input ulong  InpMagic              = 20261217;  // Magic number for QuantForge trades
input int    InpDeviationPoints    = 20;        // Max price deviation (slippage), points

#define EA_VERSION     "1.00"
#define ACK_CACHE_SIZE 200
#define HTTP_TIMEOUT   5000
#define FIELD_COUNT    14

CTrade g_trade;
string g_terminalId = "";
string g_token      = "";
bool   g_stopped    = false;   // revoked or pairing failed: do nothing until re-attached
int    g_failures   = 0;
string g_ackIds[ACK_CACHE_SIZE];
string g_ackBodies[ACK_CACHE_SIZE];
int    g_ackNext    = 0;

//+------------------------------------------------------------------+
int OnInit()
  {
   if(StringFind(InpBridgeUrl, "http") != 0)
     {
      Alert("QuantForge: set InpBridgeUrl to your bridge address, e.g. https://bridge.yourdomain.com");
      return(INIT_PARAMETERS_INCORRECT);
     }
   if(InpSyncSeconds < 1 || InpMaxLots <= 0)
      return(INIT_PARAMETERS_INCORRECT);

   g_trade.SetExpertMagicNumber(InpMagic);
   g_trade.SetDeviationInPoints(InpDeviationPoints);
   g_trade.SetAsyncMode(false);
   g_trade.LogLevel(LOG_LEVEL_ERRORS);

   LoadToken();
   // If the account is not loaded yet (login 0) the token is read on the first timer tick instead.
   if(AccountInfoInteger(ACCOUNT_LOGIN) != 0 && g_token == "" && InpPairingCode == "")
     {
      Alert("QuantForge: this terminal is not paired. Create a pairing code in QuantForge > Connect Broker > MT5 and enter it in InpPairingCode.");
      return(INIT_PARAMETERS_INCORRECT);
     }
   EventSetTimer(InpSyncSeconds);
   Print("QuantForge bridge EA ", EA_VERSION, " started. Trading ", (InpTradingEnabled ? "enabled" : "disabled (report only)"), ".");
   return(INIT_SUCCEEDED);
  }

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   EventKillTimer();
  }

//+------------------------------------------------------------------+
void OnTimer()
  {
   if(g_stopped)
      return;
   // Account data may not be loaded yet right after the terminal starts.
   if(AccountInfoInteger(ACCOUNT_LOGIN) == 0)
      return;
   if(g_token == "")
      LoadToken();
   if(g_token == "")
     {
      if(!Pair())
         return;
     }
   Sync();
  }

//+------------------------------------------------------------------+
//| Pairing and token storage                                        |
//+------------------------------------------------------------------+
string TokenFile()
  {
   return("QuantForge\\bridge_" + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)) + ".dat");
  }

void LoadToken()
  {
   if(AccountInfoInteger(ACCOUNT_LOGIN) == 0 || !FileIsExist(TokenFile()))
      return;
   int h = FileOpen(TokenFile(), FILE_READ | FILE_TXT | FILE_ANSI);
   if(h == INVALID_HANDLE)
      return;
   g_terminalId = FileReadString(h);
   g_token      = FileReadString(h);
   FileClose(h);
  }

bool SaveToken()
  {
   int h = FileOpen(TokenFile(), FILE_WRITE | FILE_TXT | FILE_ANSI);
   if(h == INVALID_HANDLE)
     {
      PrintFormat("QuantForge: cannot save the token file (error %d)", GetLastError());
      return(false);
     }
   FileWriteString(h, g_terminalId + "\r\n");
   FileWriteString(h, g_token + "\r\n");
   FileClose(h);
   return(true);
  }

void ForgetToken()
  {
   g_token = "";
   g_terminalId = "";
   if(FileIsExist(TokenFile()))
      FileDelete(TokenFile());
  }

bool Pair()
  {
   if(InpPairingCode == "")
     {
      Alert("QuantForge: no pairing code. Create one in QuantForge and enter it in InpPairingCode.");
      g_stopped = true;
      return(false);
     }
   string body = "{\"code\":" + J(InpPairingCode)
                 + ",\"login\":" + J(IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)))
                 + ",\"server\":" + J(AccountInfoString(ACCOUNT_SERVER))
                 + ",\"company\":" + J(AccountInfoString(ACCOUNT_COMPANY))
                 + ",\"currency\":" + J(AccountInfoString(ACCOUNT_CURRENCY)) + "}";
   string resp;
   int status = HttpPost("/ea/pair", body, false, resp);
   if(status == -1)
      return(false);  // network problem: retry on the next timer tick
   if(status != 200)
     {
      Alert("QuantForge: pairing failed (", status, "): ", resp, ". Create a new pairing code and re-attach the EA.");
      g_stopped = true;   // codes are single use; do not retry
      return(false);
     }
   g_terminalId = JsonString(resp, "terminalId");
   g_token      = JsonString(resp, "token");
   if(g_token == "")
     {
      Alert("QuantForge: unexpected pairing response.");
      g_stopped = true;
      return(false);
     }
   SaveToken();
   Print("QuantForge: paired as terminal ", g_terminalId, ". You can clear InpPairingCode now.");
   return(true);
  }

//+------------------------------------------------------------------+
//| Sync loop                                                        |
//+------------------------------------------------------------------+
void Sync()
  {
   string resp;
   int status = HttpPost("/ea/snapshot", BuildSnapshot(), true, resp);
   if(status == 401)
     {
      Alert("QuantForge: access for this terminal was revoked or the token is invalid. Pair again with a new code.");
      ForgetToken();
      g_stopped = true;
      return;
     }
   if(status != 200)
     {
      g_failures++;
      if(g_failures == 1 || g_failures % 30 == 0)
         PrintFormat("QuantForge: bridge unreachable (status %d, %d failures). No new instructions will run until it is back.", status, g_failures);
      return;
     }
   if(g_failures > 0)
      Print("QuantForge: bridge connection restored.");
   g_failures = 0;
   ProcessInstructions(resp);
  }

void ProcessInstructions(const string resp)
  {
   string lines[];
   int n = StringSplit(resp, '\n', lines);
   if(n < 1)
      return;
   string head[];
   if(StringSplit(lines[0], '|', head) < 2 || head[0] != "OK")
      return;
   long   bridgeNow = StringToInteger(head[1]);
   ulong  received  = GetTickCount64();

   for(int i = 1; i < n; i++)
     {
      string line = lines[i];
      StringTrimLeft(line);
      StringTrimRight(line);
      if(StringLen(line) == 0)
         continue;
      string f[];
      if(StringSplit(line, '|', f) < FIELD_COUNT)
        {
         Print("QuantForge: ignored malformed instruction: ", line);
         continue;
        }
      string id = f[0];
      string ack;
      if(CachedAck(id, ack))
        {
         SendAck(ack);   // redelivery: never execute twice, just repeat the answer
         continue;
        }
      long remainingMs = (StringToInteger(f[11]) - bridgeNow) * 1000 - (long)(GetTickCount64() - received);
      if(remainingMs <= 0)
         ack = AckJson(id, false, "", 0, "Instruction expired before execution", "");
      else
         ack = Execute(f);
      RememberAck(id, ack);
      SendAck(ack);
     }
  }

void SendAck(const string ack)
  {
   string resp;
   int status = HttpPost("/ea/ack", ack, true, resp);
   if(status != 200)
      PrintFormat("QuantForge: ack not delivered (status %d); it will be repeated if the bridge resends the instruction.", status);
  }

//+------------------------------------------------------------------+
//| Instruction execution                                            |
//| f: id|kind|clientOrderId|symbol|side|units|orderType|price|sl|tp|ticket|expiresAt|fromMs|toMs
//+------------------------------------------------------------------+
string Execute(string &f[])
  {
   string id   = f[0];
   string kind = f[1];
   if(kind == "history")
      return(ExecuteHistory(id, StringToInteger(f[12]), StringToInteger(f[13])));

   if(!InpTradingEnabled)
      return(AckJson(id, false, "", 0, "Trading is disabled in the EA settings (report-only mode)", ""));
   if(!TradingAllowed())
      return(AckJson(id, false, "", 0, "Trading is not allowed in this terminal (AutoTrading off or account read-only)", ""));

   if(kind == "open")
      return(ExecuteOpen(id, f[2], f[3], f[4], StringToDouble(f[5]), f[6], StringToDouble(f[7]), StringToDouble(f[8]), StringToDouble(f[9])));
   if(kind == "modify")
      return(ExecuteModify(id, (ulong)StringToInteger(f[10]), f[8], f[9]));
   if(kind == "close")
      return(ExecuteClose(id, (ulong)StringToInteger(f[10])));
   return(AckJson(id, false, "", 0, "Unknown instruction kind: " + kind, ""));
  }

string ExecuteOpen(const string id, const string clientOrderId, const string platformSymbol, const string side,
                   const double units, const string orderType, const double price, const double sl, const double tp)
  {
   if(!SymbolAllowed(platformSymbol))
      return(AckJson(id, false, "", 0, platformSymbol + " is not in this EA's allowed symbols", ""));
   string sym = BrokerSymbol(platformSymbol);
   if(sym == "")
      return(AckJson(id, false, "", 0, "Symbol " + platformSymbol + " not found at this broker (check InpSymbolSuffix)", ""));

   string comment = "QF:" + clientOrderId;
   ulong existing = FindByComment(comment);
   if(existing > 0)
      return(AckJson(id, true, IntegerToString((long)existing), 0, "", ""));   // already executed earlier

   string err = "";
   double lots = UnitsToLots(sym, units, err);
   if(lots <= 0)
      return(AckJson(id, false, "", 0, err, ""));

   int    digits = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
   double nsl = sl > 0 ? NormalizeDouble(sl, digits) : 0;
   double ntp = tp > 0 ? NormalizeDouble(tp, digits) : 0;
   double npx = price > 0 ? NormalizeDouble(price, digits) : 0;

   g_trade.SetTypeFillingBySymbol(sym);
   bool sent = false;
   if(orderType == "market")
      sent = (side == "buy") ? g_trade.Buy(lots, sym, 0, nsl, ntp, comment)
                             : g_trade.Sell(lots, sym, 0, nsl, ntp, comment);
   else if(orderType == "limit")
      sent = (side == "buy") ? g_trade.BuyLimit(lots, npx, sym, nsl, ntp, ORDER_TIME_GTC, 0, comment)
                             : g_trade.SellLimit(lots, npx, sym, nsl, ntp, ORDER_TIME_GTC, 0, comment);
   else if(orderType == "stop")
      sent = (side == "buy") ? g_trade.BuyStop(lots, npx, sym, nsl, ntp, ORDER_TIME_GTC, 0, comment)
                             : g_trade.SellStop(lots, npx, sym, nsl, ntp, ORDER_TIME_GTC, 0, comment);
   else
      return(AckJson(id, false, "", 0, "Unknown order type: " + orderType, ""));

   return(TradeResultAck(id, sent));
  }

string ExecuteModify(const string id, const ulong ticket, const string slText, const string tpText)
  {
   if(!PositionSelectByTicket(ticket))
      return(AckJson(id, false, "", 0, "Position " + IntegerToString((long)ticket) + " not found", ""));
   if(!InpManageAllPositions && (ulong)PositionGetInteger(POSITION_MAGIC) != InpMagic)
      return(AckJson(id, false, "", 0, "Position was not opened by QuantForge (enable InpManageAllPositions to allow this)", ""));
   string sym    = PositionGetString(POSITION_SYMBOL);
   int    digits = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
   // An empty field keeps the current level.
   double sl = slText == "" ? PositionGetDouble(POSITION_SL) : NormalizeDouble(StringToDouble(slText), digits);
   double tp = tpText == "" ? PositionGetDouble(POSITION_TP) : NormalizeDouble(StringToDouble(tpText), digits);
   bool sent = g_trade.PositionModify(ticket, sl, tp);
   return(TradeResultAck(id, sent, IntegerToString((long)ticket)));
  }

string ExecuteClose(const string id, const ulong ticket)
  {
   if(!PositionSelectByTicket(ticket))
      return(AckJson(id, false, "", 0, "Position " + IntegerToString((long)ticket) + " not found (already closed?)", ""));
   if(!InpManageAllPositions && (ulong)PositionGetInteger(POSITION_MAGIC) != InpMagic)
      return(AckJson(id, false, "", 0, "Position was not opened by QuantForge (enable InpManageAllPositions to allow this)", ""));
   g_trade.SetTypeFillingBySymbol(PositionGetString(POSITION_SYMBOL));
   bool sent = g_trade.PositionClose(ticket, (ulong)InpDeviationPoints);
   return(TradeResultAck(id, sent, IntegerToString((long)ticket)));
  }

string TradeResultAck(const string id, const bool sent, const string fallbackTicket = "")
  {
   uint rc = g_trade.ResultRetcode();
   bool ok = sent && (rc == TRADE_RETCODE_DONE || rc == TRADE_RETCODE_DONE_PARTIAL || rc == TRADE_RETCODE_PLACED);
   if(!ok)
      return(AckJson(id, false, "", 0, g_trade.ResultRetcodeDescription() + " (" + IntegerToString((long)rc) + ")", ""));
   // For modify/close report the position ticket; for new orders the order ticket (= position ticket once filled).
   ulong  order  = g_trade.ResultOrder();
   string ticket = fallbackTicket != "" ? fallbackTicket : IntegerToString((long)order);
   return(AckJson(id, true, ticket, g_trade.ResultPrice(), "", ""));
  }

string ExecuteHistory(const string id, const long fromMs, const long toMs)
  {
   long offset = ServerOffsetSeconds();
   datetime from = (datetime)(fromMs / 1000 + offset);
   datetime to   = (datetime)(toMs / 1000 + offset);
   if(!HistorySelect(from, to))
      return(AckJson(id, false, "", 0, "HistorySelect failed", ""));
   string data = "[";
   int total = HistoryDealsTotal();
   int count = 0;
   for(int i = 0; i < total && count < 500; i++)
     {
      ulong deal = HistoryDealGetTicket(i);
      if(deal == 0)
         continue;
      long type = HistoryDealGetInteger(deal, DEAL_TYPE);
      string sym = HistoryDealGetString(deal, DEAL_SYMBOL);
      double cs = sym != "" ? SymbolInfoDouble(sym, SYMBOL_TRADE_CONTRACT_SIZE) : 0;
      if(count > 0)
         data += ",";
      data += "{\"ticket\":" + J(IntegerToString((long)deal))
              + ",\"positionId\":" + J(IntegerToString(HistoryDealGetInteger(deal, DEAL_POSITION_ID)))
              + ",\"symbol\":" + J(PlatformSymbol(sym))
              + ",\"type\":" + J(DealTypeText(type))
              + ",\"entry\":" + J(DealEntryText(HistoryDealGetInteger(deal, DEAL_ENTRY)))
              + ",\"units\":" + N(HistoryDealGetDouble(deal, DEAL_VOLUME) * cs, 2)
              + ",\"lots\":" + N(HistoryDealGetDouble(deal, DEAL_VOLUME), 2)
              + ",\"price\":" + N(HistoryDealGetDouble(deal, DEAL_PRICE), 8)
              + ",\"profit\":" + N(HistoryDealGetDouble(deal, DEAL_PROFIT), 2)
              + ",\"commission\":" + N(HistoryDealGetDouble(deal, DEAL_COMMISSION), 2)
              + ",\"swap\":" + N(HistoryDealGetDouble(deal, DEAL_SWAP), 2)
              + ",\"magic\":" + IntegerToString(HistoryDealGetInteger(deal, DEAL_MAGIC))
              + ",\"comment\":" + J(HistoryDealGetString(deal, DEAL_COMMENT))
              + ",\"time\":" + IntegerToString(ServerToUtcMs((datetime)HistoryDealGetInteger(deal, DEAL_TIME)))
              + "}";
      count++;
     }
   data += "]";
   return(AckJson(id, true, "", 0, "", data));
  }

//+------------------------------------------------------------------+
//| Snapshot                                                         |
//+------------------------------------------------------------------+
string BuildSnapshot()
  {
   long mode = AccountInfoInteger(ACCOUNT_TRADE_MODE);
   string account = "{\"accountId\":" + J(IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)))
                    + ",\"broker\":" + J(AccountInfoString(ACCOUNT_COMPANY))
                    + ",\"server\":" + J(AccountInfoString(ACCOUNT_SERVER))
                    + ",\"platform\":\"mt5\""
                    + ",\"type\":" + J(mode == ACCOUNT_TRADE_MODE_REAL ? "live" : "demo")
                    + ",\"currency\":" + J(AccountInfoString(ACCOUNT_CURRENCY))
                    + ",\"balance\":" + N(AccountInfoDouble(ACCOUNT_BALANCE), 2)
                    + ",\"equity\":" + N(AccountInfoDouble(ACCOUNT_EQUITY), 2)
                    + ",\"margin\":" + N(AccountInfoDouble(ACCOUNT_MARGIN), 2)
                    + ",\"freeMargin\":" + N(AccountInfoDouble(ACCOUNT_MARGIN_FREE), 2)
                    + ",\"leverage\":" + IntegerToString(AccountInfoInteger(ACCOUNT_LEVERAGE))
                    + ",\"hedging\":" + (AccountInfoInteger(ACCOUNT_MARGIN_MODE) == ACCOUNT_MARGIN_MODE_RETAIL_HEDGING ? "true" : "false")
                    + "}";

   string positions = "[";
   int pn = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0)
         continue;
      string sym = PositionGetString(POSITION_SYMBOL);
      double cs  = SymbolInfoDouble(sym, SYMBOL_TRADE_CONTRACT_SIZE);
      double vol = PositionGetDouble(POSITION_VOLUME);
      if(pn > 0)
         positions += ",";
      positions += "{\"id\":" + J(IntegerToString((long)ticket))
                   + ",\"symbol\":" + J(PlatformSymbol(sym))
                   + ",\"side\":" + J(PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY ? "buy" : "sell")
                   + ",\"units\":" + N(vol * cs, 2)
                   + ",\"lots\":" + N(vol, 2)
                   + ",\"openPrice\":" + N(PositionGetDouble(POSITION_PRICE_OPEN), 8)
                   + ",\"currentPrice\":" + N(PositionGetDouble(POSITION_PRICE_CURRENT), 8)
                   + ",\"stopLoss\":" + NOrNull(PositionGetDouble(POSITION_SL))
                   + ",\"takeProfit\":" + NOrNull(PositionGetDouble(POSITION_TP))
                   + ",\"profit\":" + N(PositionGetDouble(POSITION_PROFIT), 2)
                   + ",\"swap\":" + N(PositionGetDouble(POSITION_SWAP), 2)
                   + ",\"openTime\":" + IntegerToString(ServerToUtcMs((datetime)PositionGetInteger(POSITION_TIME)))
                   + ",\"magic\":" + IntegerToString(PositionGetInteger(POSITION_MAGIC))
                   + ",\"comment\":" + J(PositionGetString(POSITION_COMMENT))
                   + "}";
      pn++;
     }
   positions += "]";

   string orders = "[";
   int on = 0;
   for(int i = OrdersTotal() - 1; i >= 0; i--)
     {
      ulong ticket = OrderGetTicket(i);
      if(ticket == 0)
         continue;
      string sym = OrderGetString(ORDER_SYMBOL);
      double cs  = SymbolInfoDouble(sym, SYMBOL_TRADE_CONTRACT_SIZE);
      double vol = OrderGetDouble(ORDER_VOLUME_CURRENT);
      if(on > 0)
         orders += ",";
      orders += "{\"id\":" + J(IntegerToString((long)ticket))
                + ",\"symbol\":" + J(PlatformSymbol(sym))
                + ",\"type\":" + J(OrderTypeText(OrderGetInteger(ORDER_TYPE)))
                + ",\"units\":" + N(vol * cs, 2)
                + ",\"lots\":" + N(vol, 2)
                + ",\"price\":" + N(OrderGetDouble(ORDER_PRICE_OPEN), 8)
                + ",\"stopLoss\":" + NOrNull(OrderGetDouble(ORDER_SL))
                + ",\"takeProfit\":" + NOrNull(OrderGetDouble(ORDER_TP))
                + ",\"time\":" + IntegerToString(ServerToUtcMs((datetime)OrderGetInteger(ORDER_TIME_SETUP)))
                + ",\"comment\":" + J(OrderGetString(ORDER_COMMENT))
                + "}";
      on++;
     }
   orders += "]";

   return("{\"account\":" + account
          + ",\"positions\":" + positions
          + ",\"orders\":" + orders
          + ",\"tradeAllowed\":" + (InpTradingEnabled && TradingAllowed() ? "true" : "false")
          + ",\"eaVersion\":" + J(EA_VERSION) + "}");
  }

bool TradingAllowed()
  {
   return(TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) != 0
          && MQLInfoInteger(MQL_TRADE_ALLOWED) != 0
          && AccountInfoInteger(ACCOUNT_TRADE_ALLOWED) != 0
          && AccountInfoInteger(ACCOUNT_TRADE_EXPERT) != 0);
  }

//+------------------------------------------------------------------+
//| Symbols, volumes, time                                           |
//+------------------------------------------------------------------+
string BrokerSymbol(const string platformSymbol)
  {
   if(InpSymbolSuffix != "" && SymbolSelect(platformSymbol + InpSymbolSuffix, true))
      return(platformSymbol + InpSymbolSuffix);
   if(SymbolSelect(platformSymbol, true))
      return(platformSymbol);
   return("");
  }

string PlatformSymbol(const string brokerSymbol)
  {
   int sl = StringLen(InpSymbolSuffix);
   int bl = StringLen(brokerSymbol);
   if(sl > 0 && bl > sl && StringSubstr(brokerSymbol, bl - sl) == InpSymbolSuffix)
      return(StringSubstr(brokerSymbol, 0, bl - sl));
   return(brokerSymbol);
  }

bool SymbolAllowed(const string platformSymbol)
  {
   if(InpAllowedSymbols == "")
      return(true);
   string list[];
   int n = StringSplit(InpAllowedSymbols, ',', list);
   string want = platformSymbol;
   StringToUpper(want);
   for(int i = 0; i < n; i++)
     {
      string s = list[i];
      StringTrimLeft(s);
      StringTrimRight(s);
      StringToUpper(s);
      if(s == want)
         return(true);
     }
   return(false);
  }

double UnitsToLots(const string sym, const double units, string &err)
  {
   double cs   = SymbolInfoDouble(sym, SYMBOL_TRADE_CONTRACT_SIZE);
   double step = SymbolInfoDouble(sym, SYMBOL_VOLUME_STEP);
   double vmin = SymbolInfoDouble(sym, SYMBOL_VOLUME_MIN);
   double vmax = SymbolInfoDouble(sym, SYMBOL_VOLUME_MAX);
   if(cs <= 0 || step <= 0)
     {
      err = "Contract size or volume step unavailable for " + sym;
      return(0);
     }
   double lots = MathFloor(units / cs / step + 1e-9) * step;
   lots = NormalizeDouble(lots, VolumeDigits(step));
   if(lots < vmin)
     {
      err = StringFormat("%.0f units is below the minimum volume of %.2f lots for %s", units, vmin, sym);
      return(0);
     }
   if(lots > vmax)
     {
      err = StringFormat("%.2f lots exceeds the broker maximum of %.2f", lots, vmax);
      return(0);
     }
   if(lots > InpMaxLots)
     {
      err = StringFormat("%.2f lots exceeds this EA's limit of %.2f lots (InpMaxLots)", lots, InpMaxLots);
      return(0);
     }
   return(lots);
  }

int VolumeDigits(const double step)
  {
   int d = 0;
   while(d < 8)
     {
      double scaled = step * MathPow(10, d);
      if(MathAbs(scaled - MathRound(scaled)) < 1e-9)
         break;
      d++;
     }
   return(d);
  }

// Broker server time minus UTC, rounded to the nearest 15 minutes.
long ServerOffsetSeconds()
  {
   double diff = (double)(TimeTradeServer() - TimeGMT());
   return((long)MathRound(diff / 900.0) * 900);
  }

long ServerToUtcMs(const datetime serverTime)
  {
   return(((long)serverTime - ServerOffsetSeconds()) * 1000);
  }

// Looks for a QuantForge order already executed with this comment (protects against duplicates after a restart).
// Note: a few brokers overwrite order comments; the in-memory ack cache still prevents duplicates while the EA runs.
ulong FindByComment(const string comment)
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t > 0 && PositionGetString(POSITION_COMMENT) == comment)
         return(t);
     }
   for(int i = OrdersTotal() - 1; i >= 0; i--)
     {
      ulong t = OrderGetTicket(i);
      if(t > 0 && OrderGetString(ORDER_COMMENT) == comment)
         return(t);
     }
   if(HistorySelect(TimeCurrent() - 7 * 86400, TimeCurrent() + 86400))
     {
      for(int i = HistoryOrdersTotal() - 1; i >= 0; i--)
        {
         ulong t = HistoryOrderGetTicket(i);
         if(t > 0 && HistoryOrderGetString(t, ORDER_COMMENT) == comment
            && HistoryOrderGetInteger(t, ORDER_STATE) == ORDER_STATE_FILLED)
            return(t);
        }
     }
   return(0);
  }

//+------------------------------------------------------------------+
//| Ack cache (so a redelivered instruction never runs twice)       |
//+------------------------------------------------------------------+
bool CachedAck(const string id, string &ack)
  {
   for(int i = 0; i < ACK_CACHE_SIZE; i++)
      if(g_ackIds[i] == id)
        {
         ack = g_ackBodies[i];
         return(true);
        }
   return(false);
  }

void RememberAck(const string id, const string ack)
  {
   g_ackIds[g_ackNext]    = id;
   g_ackBodies[g_ackNext] = ack;
   g_ackNext = (g_ackNext + 1) % ACK_CACHE_SIZE;
  }

string AckJson(const string id, const bool ok, const string ticket, const double price, const string error, const string data)
  {
   string s = "{\"id\":" + J(id)
              + ",\"ok\":" + (ok ? "true" : "false")
              + ",\"ticket\":" + J(ticket)
              + ",\"price\":" + N(price, 8)
              + ",\"error\":" + J(error);
   if(data != "")
      s += ",\"data\":" + data;
   return(s + "}");
  }

//+------------------------------------------------------------------+
//| HTTP and JSON helpers                                            |
//+------------------------------------------------------------------+
string BridgeUrl(const string path)
  {
   string base = InpBridgeUrl;
   while(StringLen(base) > 0 && StringSubstr(base, StringLen(base) - 1) == "/")
      base = StringSubstr(base, 0, StringLen(base) - 1);
   return(base + path);
  }

int HttpPost(const string path, const string body, const bool auth, string &response)
  {
   char data[];
   char result[];
   string resultHeaders;
   int len = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(len > 0)
      ArrayResize(data, len - 1);   // drop the terminating zero
   string headers = "Content-Type: application/json\r\n";
   if(auth)
      headers += "Authorization: Bearer " + g_token + "\r\n";
   ResetLastError();
   int status = WebRequest("POST", BridgeUrl(path), headers, HTTP_TIMEOUT, data, result, resultHeaders);
   if(status == -1)
     {
      int err = GetLastError();
      if(err == 4014)
         Print("QuantForge: WebRequest is blocked. Add ", InpBridgeUrl, " under Tools > Options > Expert Advisors > Allow WebRequest for listed URL.");
      else if(g_failures == 0)
         PrintFormat("QuantForge: WebRequest error %d", err);
      response = "";
      return(-1);
     }
   response = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
   return(status);
  }

// JSON string literal.
string J(const string s)
  {
   string out = "";
   int n = StringLen(s);
   for(int i = 0; i < n; i++)
     {
      ushort c = StringGetCharacter(s, i);
      if(c == '"')
         out += "\\\"";
      else if(c == '\\')
         out += "\\\\";
      else if(c == '\n')
         out += "\\n";
      else if(c == '\r')
         out += "\\r";
      else if(c == '\t')
         out += "\\t";
      else if(c < 0x20)
         out += StringFormat("\\u%04x", c);
      else
         out += ShortToString(c);
     }
   return("\"" + out + "\"");
  }

// JSON number.
string N(const double v, const int digits)
  {
   if(!MathIsValidNumber(v))
      return("null");
   return(DoubleToString(v, digits));
  }

// JSON number, or null when the level is not set (MT5 uses 0).
string NOrNull(const double v)
  {
   return(v == 0 ? "null" : N(v, 8));
  }

// Reads a simple "key":"value" pair (values without escapes, e.g. tokens).
string JsonString(const string json, const string key)
  {
   string marker = "\"" + key + "\":\"";
   int start = StringFind(json, marker);
   if(start < 0)
      return("");
   start += StringLen(marker);
   int end = StringFind(json, "\"", start);
   if(end < 0)
      return("");
   return(StringSubstr(json, start, end - start));
  }

string DealTypeText(const long t)
  {
   switch((int)t)
     {
      case DEAL_TYPE_BUY:     return("buy");
      case DEAL_TYPE_SELL:    return("sell");
      case DEAL_TYPE_BALANCE: return("balance");
      case DEAL_TYPE_CREDIT:  return("credit");
      case DEAL_TYPE_CHARGE:  return("charge");
      case DEAL_TYPE_COMMISSION: return("commission");
     }
   return("other");
  }

string DealEntryText(const long e)
  {
   switch((int)e)
     {
      case DEAL_ENTRY_IN:     return("in");
      case DEAL_ENTRY_OUT:    return("out");
      case DEAL_ENTRY_INOUT:  return("inout");
      case DEAL_ENTRY_OUT_BY: return("out_by");
     }
   return("other");
  }

string OrderTypeText(const long t)
  {
   switch((int)t)
     {
      case ORDER_TYPE_BUY_LIMIT:  return("buy_limit");
      case ORDER_TYPE_SELL_LIMIT: return("sell_limit");
      case ORDER_TYPE_BUY_STOP:   return("buy_stop");
      case ORDER_TYPE_SELL_STOP:  return("sell_stop");
      case ORDER_TYPE_BUY_STOP_LIMIT:  return("buy_stop_limit");
      case ORDER_TYPE_SELL_STOP_LIMIT: return("sell_stop_limit");
     }
   return("other");
  }
//+------------------------------------------------------------------+
